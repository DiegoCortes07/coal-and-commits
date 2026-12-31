import { curateMuseumExhibits } from './detectors.mjs';
import { assertNoRawSecrets, redactText } from './redact.mjs';
import {
  CONNECTOR_STATUS,
  MUSEUM_VERSION,
  WINGS,
  computeMuseumStats,
  parseLocalClock,
} from './schema.mjs';
import { createHash } from 'node:crypto';

const GITHUB_API_BASE = 'https://api.github.com';
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
const MAX_PATCH_BYTES = 10 * 1024;
const MAX_PUBLIC_REPOS = 4;
const MAX_COMMITS_PER_REPO = 18;
const MAX_DETAIL_COMMITS_PER_REPO = 6;

const VALID_LOGIN_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const VALID_REPO_NAME_RE = /^[A-Za-z0-9_.-]{1,100}$/;

function capUtf8(text, maxBytes) {
  const buf = Buffer.from(String(text || ''), 'utf8');
  if (buf.byteLength <= maxBytes) return String(text || '');
  let end = maxBytes;
  while (end > 0 && (buf[end] & 0xc0) === 0x80) end -= 1;
  return buf.subarray(0, end).toString('utf8');
}

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

/**
 * Parse a visitor-supplied GitHub URL, `owner/repo` slug, or `@username`.
 * Strictly rejects non-GitHub hosts, credentials, traversal, or malformed inputs.
 *
 * @param {string} rawInput
 * @returns {{ kind: 'user', owner: string } | { kind: 'repo', owner: string, repo: string, fullName: string }}
 */
export function parseGitHubInput(rawInput) {
  if (typeof rawInput !== 'string') {
    throw createHttpError(400, 'Enter a public GitHub username, owner/repo, or github.com URL.');
  }
  const rawTrimmed = rawInput.trim();
  if (!rawTrimmed || rawTrimmed.length > 220) {
    throw createHttpError(400, 'Enter a valid public GitHub username or github.com link.');
  }
  if (/[\0\r\n\t\\]/.test(rawTrimmed)) {
    throw createHttpError(400, 'Invalid characters in GitHub input.');
  }
  if (/%2e|%2f|%5c/i.test(rawTrimmed) || rawTrimmed.includes('..')) {
    throw createHttpError(400, 'Path traversal is not allowed in GitHub input.');
  }

  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(rawTrimmed);
  if (hasScheme && !/^https?:\/\//i.test(rawTrimmed)) {
    throw createHttpError(400, 'Only public https://github.com links are accepted.');
  }

  const trimmed = hasScheme ? rawTrimmed : rawTrimmed.replace(/^@+/, '');
  if (!trimmed) {
    throw createHttpError(400, 'Enter a valid public GitHub username or github.com link.');
  }

  const isUrlLike = /^https?:\/\//i.test(trimmed) || /^(?:www\.)?github\.com\//i.test(trimmed);
  let pathSegments;

  if (isUrlLike) {
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    let parsed;
    try {
      parsed = new URL(normalized);
    } catch {
      throw createHttpError(400, 'Invalid GitHub URL.');
    }
    const host = parsed.hostname.toLowerCase();
    if (host !== 'github.com' && host !== 'www.github.com') {
      throw createHttpError(400, 'Only public github.com links are accepted.');
    }
    if (parsed.username || parsed.password) {
      throw createHttpError(400, 'GitHub URLs must not contain embedded credentials.');
    }
    if (parsed.port) {
      throw createHttpError(400, 'Custom ports are not allowed in GitHub URLs.');
    }

    const rawPathPart = normalized.replace(/^https?:\/\/[^/?#]+/i, '').split(/[?#]/, 1)[0];
    const rawSegments = rawPathPart.split('/').filter(Boolean);
    if (rawSegments.some((seg) => seg === '.' || seg === '..')) {
      throw createHttpError(400, 'Path traversal is not allowed in GitHub URLs.');
    }

    pathSegments = parsed.pathname
      .replace(/\/+$/, '')
      .replace(/\.git$/i, '')
      .split('/')
      .filter(Boolean);
  } else {
    if (trimmed.includes('@') || trimmed.includes(':') || trimmed.includes('?') || trimmed.includes('#')) {
      throw createHttpError(400, 'Enter a public GitHub username, owner/repo, or github.com URL.');
    }
    const rawSegments = trimmed.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
    if (rawSegments.some((seg) => seg === '.' || seg === '..')) {
      throw createHttpError(400, 'Path traversal is not allowed in GitHub input.');
    }
    if (rawSegments.length > 2) {
      throw createHttpError(400, 'Enter a GitHub username or owner/repo slug.');
    }
    pathSegments = trimmed
      .replace(/\/+$/, '')
      .replace(/\.git$/i, '')
      .replace(/^\/+|\/+$/g, '')
      .split('/')
      .filter(Boolean);
  }

  if (pathSegments.length === 0) {
    throw createHttpError(400, 'Enter a GitHub username or repository link (e.g. github.com/octocat).');
  }

  const owner = pathSegments[0];
  if (!VALID_LOGIN_RE.test(owner)) {
    throw createHttpError(400, `Invalid GitHub username: "${owner.slice(0, 40)}".`);
  }

  if (pathSegments.length === 1) {
    return { kind: 'user', owner };
  }

  const repoName = pathSegments[1];
  if (
    !VALID_REPO_NAME_RE.test(repoName) ||
    repoName === '.' ||
    repoName === '..'
  ) {
    throw createHttpError(400, `Invalid GitHub repository name: "${repoName.slice(0, 40)}".`);
  }

  return {
    kind: 'repo',
    owner,
    repo: repoName,
    fullName: `${owner}/${repoName}`,
  };
}

async function fetchPublicJson(requestFn, path) {
  const url = `${GITHUB_API_BASE}${path}`;
  let response;
  try {
    response = await requestFn(url, {
      method: 'GET',
      headers: {
        accept: 'application/vnd.github+json',
        'user-agent': 'coal-and-commits-public-demo/1.0',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    throw createHttpError(502, `Could not reach public GitHub API (${err?.name === 'TimeoutError' ? 'timeout' : 'network error'}).`);
  }

  if (response.status === 404) {
    throw createHttpError(404, 'GitHub user or public repository was not found.');
  }
  if (response.status === 403 || response.status === 429) {
    throw createHttpError(
      429,
      'GitHub public API rate limit reached for this server. Try a single owner/repo link or retry in a minute.',
    );
  }
  if (!response.ok) {
    throw createHttpError(502, `GitHub returned HTTP ${response.status}.`);
  }

  const declared = Number(response.headers?.get?.('content-length'));
  if (Number.isFinite(declared) && declared > MAX_RESPONSE_BYTES) {
    throw createHttpError(502, 'GitHub response exceeded safety size limit.');
  }

  const reader = response.body?.getReader?.();
  if (!reader) {
    try {
      return await response.json();
    } catch {
      throw createHttpError(502, 'GitHub returned an invalid JSON payload.');
    }
  }
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_RESPONSE_BYTES) {
      await reader.cancel();
      throw createHttpError(502, 'GitHub response exceeded safety size limit.');
    }
    chunks.push(Buffer.from(value));
  }
  try {
    return JSON.parse(Buffer.concat(chunks, total).toString('utf8'));
  } catch {
    throw createHttpError(502, 'GitHub returned an invalid JSON payload.');
  }
}

function makeVaultSeal(repo, shaOrId) {
  const sealHex = createHash('sha256')
    .update(`coal-commits-vault-v1:${repo || ''}:${shaOrId || ''}`)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();
  return {
    sealHex,
    seal: `VAULT-SEAL-${sealHex}`,
    shortSeal: `SEAL-${sealHex.slice(0, 4)}`,
  };
}

function scrubVaultShasFromString(text, sealEntries) {
  if (typeof text !== 'string' || !text) return text;
  let result = text;
  for (const entry of sealEntries) {
    if (entry.fullSha) {
      result = result.replace(new RegExp(entry.fullSha, 'gi'), entry.seal);
    }
    if (entry.shortSha) {
      result = result.replace(new RegExp(`\\b${entry.shortSha}\\b`, 'gi'), entry.shortSeal);
    }
  }
  return result;
}

function scrubVaultShasDeep(value, sealEntries) {
  if (sealEntries.length === 0) return value;
  if (typeof value === 'string') return scrubVaultShasFromString(value, sealEntries);
  if (Array.isArray(value)) return value.map((item) => scrubVaultShasDeep(item, sealEntries));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = scrubVaultShasDeep(v, sealEntries);
    }
    return out;
  }
  return value;
}

function enforceZeroLinkVaultOnExhibits(exhibits) {
  const sealedBySha = new Map();
  const sealEntries = [];

  for (const ex of exhibits) {
    if (ex.wing !== 'boveda-censurada') continue;
    const origSha = typeof ex.evidence?.sha === 'string' ? ex.evidence.sha.trim() : '';
    const info = makeVaultSeal(ex.evidence?.repo || '', origSha || ex.id);
    const fullSha = /^[a-f0-9]{7,40}$/i.test(origSha) ? origSha : null;
    const shortSha = fullSha ? fullSha.slice(0, 7) : null;
    const entry = { ...info, fullSha, shortSha };
    if (fullSha) {
      sealedBySha.set(fullSha.toLowerCase(), entry);
    }
    sealEntries.push(entry);
  }

  return exhibits.map((ex) => {
    const origSha = typeof ex.evidence?.sha === 'string' ? ex.evidence.sha.trim() : '';
    const isVaultWing = ex.wing === 'boveda-censurada';
    const matchedSeal = origSha ? sealedBySha.get(origSha.toLowerCase()) : null;

    if (isVaultWing || matchedSeal) {
      const sealInfo = matchedSeal || makeVaultSeal(ex.evidence?.repo || '', origSha || ex.id);
      const nextId = isVaultWing
        ? ex.id.includes('VAULT-SEAL-')
          ? ex.id
          : `boveda-censurada--sealed--${sealInfo.sealHex.toLowerCase()}`
        : `${ex.wing}--sealed--${sealInfo.sealHex.toLowerCase()}`;

      const sealedExhibit = {
        ...ex,
        id: nextId,
        evidence: {
          ...ex.evidence,
          sha: sealInfo.seal,
          shortSha: sealInfo.shortSeal,
          commitUrl: null,
          relatedCommits: [],
          vaultSealed: true,
        },
      };
      return scrubVaultShasDeep(sealedExhibit, sealEntries);
    }

    if (sealEntries.length === 0) return ex;

    const cleanedRelated = Array.isArray(ex.evidence?.relatedCommits)
      ? ex.evidence.relatedCommits.map((rc) => {
          const rcSha = typeof rc?.sha === 'string' ? rc.sha.trim().toLowerCase() : '';
          const rcSeal = rcSha ? sealedBySha.get(rcSha) : null;
          if (!rcSeal) return rc;
          return {
            ...rc,
            sha: rcSeal.seal,
            shortSha: rcSeal.shortSeal,
            commitUrl: null,
          };
        })
      : [];

    return scrubVaultShasDeep(
      {
        ...ex,
        evidence: {
          ...ex.evidence,
          relatedCommits: cleanedRelated,
        },
      },
      sealEntries,
    );
  });
}

/**
 * Strictly read-only, bounded public GitHub visitor audit for the interactive demo
 * ("Paste your GitHub link"). Separate from the Fly.io Sprite connector (`lib/connectors/github.mjs`),
 * which NEVER falls back to public api.github.com.
 *
 * Enforces Zero-Link Vault sealing so visitors NEVER receive links to leaked secrets.
 */
export async function auditPublicGitHubTarget(
  rawInput,
  { request = fetch, maxRepos = MAX_PUBLIC_REPOS, maxCommits = MAX_COMMITS_PER_REPO } = {},
) {
  const target = parseGitHubInput(rawInput);
  const warnings = [];
  let repoList = [];

  if (target.kind === 'repo') {
    const info = await fetchPublicJson(
      request,
      `/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}`,
    );
    if (info.private) {
      throw createHttpError(400, 'Only public GitHub repositories can be audited.');
    }
    repoList = [info];
  } else {
    const listed = await fetchPublicJson(
      request,
      `/users/${encodeURIComponent(target.owner)}/repos?type=owner&sort=pushed&direction=desc&per_page=15`,
    );
    if (!Array.isArray(listed)) {
      throw createHttpError(502, 'Unexpected response while listing public repositories.');
    }
    repoList = listed
      .filter((r) => r && !r.private && !r.fork && !r.archived)
      .slice(0, Math.min(MAX_PUBLIC_REPOS, Math.max(1, Number(maxRepos) || MAX_PUBLIC_REPOS)));

    if (repoList.length === 0) {
      warnings.push(
        `No non-fork, non-archived public repositories were found for @${target.owner}.`,
      );
    }
  }

  const repoRecords = [];
  const hourlyAllCommits = Array.from({ length: 24 }, () => 0);

  for (const repoInfo of repoList) {
    const fullName = repoInfo.full_name || target.fullName;
    if (typeof fullName !== 'string' || !fullName.includes('/')) continue;
    const [owner, name] = fullName.split('/');
    if (!owner || !name) continue;
    let commitSummaries;
    try {
      commitSummaries = await fetchPublicJson(
        request,
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/commits?per_page=${Math.min(20, maxCommits)}`,
      );
    } catch (err) {
      if (err.statusCode === 429) throw err;
      warnings.push(`${fullName}: could not read commits (${err.message}).`);
      continue;
    }

    if (!Array.isArray(commitSummaries) || commitSummaries.length === 0) continue;

    const commits = [];
    for (let i = 0; i < commitSummaries.length; i += 1) {
      const summary = commitSummaries[i];
      const sha = summary?.sha;
      if (typeof sha !== 'string' || !/^[a-f0-9]{40}$/i.test(sha)) continue;

      let detail = null;
      if (i < MAX_DETAIL_COMMITS_PER_REPO) {
        try {
          detail = await fetchPublicJson(
            request,
            `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/commits/${sha}`,
          );
        } catch (err) {
          if (err.statusCode === 429) {
            warnings.push(`${fullName}: hit GitHub public rate limit after ${i} commit details; showing partial audit.`);
            break;
          }
        }
      }

      const commitObj = detail?.commit || summary.commit || {};
      const date = commitObj.author?.date || commitObj.committer?.date || new Date().toISOString();
      const clock = parseLocalClock(date);
      if (clock) hourlyAllCommits[clock.hour] += 1;

      const files = Array.isArray(detail?.files)
        ? detail.files.map((f) => ({
            path: String(f.filename || '').replace(/\\/g, '/'),
            status: f.status || 'modified',
            additions: Number(f.additions) || 0,
            deletions: Number(f.deletions) || 0,
            patch: capUtf8(f.patch || '', MAX_PATCH_BYTES),
          }))
        : [];

      commits.push({
        repo: fullName,
        sha,
        author: detail?.author?.login || summary?.author?.login || commitObj.author?.name || owner,
        date,
        message: commitObj.message || '',
        isMerge: Array.isArray(summary.parents) && summary.parents.length > 1,
        files,
      });
    }

    repoRecords.push({
      repo: fullName,
      url: `https://github.com/${fullName}`,
      defaultBranch: repoInfo.default_branch || 'main',
      commitsInspected: commits.length,
      commits,
    });
  }

  const rawExhibits = curateMuseumExhibits(repoRecords, { maxExhibits: 24 });
  const exhibits = enforceZeroLinkVaultOnExhibits(rawExhibits);

  // Defense-in-depth: confirm no raw high-confidence secret survived
  assertNoRawSecrets(JSON.stringify(exhibits));

  const exhibitCountsByRepo = new Map();
  for (const ex of exhibits) {
    const rName = ex.evidence?.repo || target.owner;
    exhibitCountsByRepo.set(rName, (exhibitCountsByRepo.get(rName) || 0) + 1);
  }

  const repos = repoRecords.map((r) => ({
    repo: r.repo,
    url: r.url,
    defaultBranch: r.defaultBranch,
    commitsInspected: r.commitsInspected,
    exhibitsFound: exhibitCountsByRepo.get(r.repo) || 0,
  }));

  const nowIso = new Date().toISOString();
  const rounds = [
    {
      roundId: 'live-preview',
      roundNumber: 1,
      timestamp: nowIso,
      source: 'public-github',
      reposInspected: repos.length,
      commitsAudited: repos.reduce((s, r) => s + r.commitsInspected, 0),
      newExhibits: exhibits.length,
      alreadyCatalogued: 0,
      totalExhibitsAfter: exhibits.length,
      connectorsUsed: ['public-github-readonly'],
      boxArchive: null,
      note: `Live public preview for @${target.owner}: ${repos.length} public repo(s) audited read-only with Zero-Link Vault sealing.`,
    },
  ];

  const baseStats = computeMuseumStats(exhibits, repos, rounds);
  const receiptSha256 = createHash('sha256')
    .update(JSON.stringify({ owner: target.owner, exhibits: exhibits.map((e) => e.id), nowIso }))
    .digest('hex');

  const report = {
    version: MUSEUM_VERSION,
    title: 'Coal & Commits',
    subtitle: "Santa's Archive of Questionable Git History",
    source: 'public-github',
    generatedAt: nowIso,
    owner: target.owner,
    receiptSha256,
    wings: WINGS,
    stats: {
      ...baseStats,
      hourlyAllCommits,
    },
    connectors: {
      github: {
        provider: 'github',
        status: CONNECTOR_STATUS.CONNECTED,
        gatewayBaseUrl: 'https://api.github.com (public read-only preview)',
        connectionPath: '/public',
        account: target.owner,
        detail: 'Visitor public GitHub preview (read-only, zero credentials). Run inside a Fly.io Sprite for Sprites 2 gateway & overnight Draft PRs.',
      },
      deepgram: {
        provider: 'deepgram',
        status: CONNECTOR_STATUS.OFFLINE,
        gatewayBaseUrl: null,
        connectionPath: null,
        account: null,
        detail: 'Browser neural voice / subtitles mode in public preview.',
      },
      pinecone: {
        provider: 'pinecone',
        status: CONNECTOR_STATUS.OFFLINE,
        gatewayBaseUrl: null,
        connectionPath: null,
        account: null,
        detail: 'Built-in BM25 + synonym search active.',
      },
      box: {
        provider: 'box',
        status: CONNECTOR_STATUS.OFFLINE,
        gatewayBaseUrl: null,
        connectionPath: null,
        account: null,
        detail: 'Box cross-night memory activates inside the Fly.io Sprite.',
      },
    },
    provenance: {
      zeroTokensOnDisk: true,
      gatewayHost: 'public-readonly-preview (Sprites 2 gateway active on Sprite)',
      readOnlyGitHub: true,
      secretsRedactedBeforePersist: baseStats.redactedSecretsCount,
      searchMode: 'local-hybrid',
      audioMode: 'webspeech-transcript',
      archiveMode: 'local-trail',
      boxArchive: null,
      pineconeSync: null,
    },
    overnightDispatch: {
      wokeAt: nowIso,
      memorySource: 'live-preview',
      reposAudited: repos.length,
      newGiftsCount: exhibits.length,
      draftPrOpened: null,
      headline: `Live audit for @${target.owner}: ${exhibits.length} holiday coal exhibit(s) wrapped across ${repos.length} public repo(s).`,
      steps: [
        `Read-only public scan of @${target.owner} (${repos.length} repo(s), ${baseStats.totalCommitsAudited} commits).`,
        `Wrapped ${exhibits.length} exhibit(s) across ${new Set(exhibits.map((e) => e.wing)).size} wing(s) with Zero-Link Vault sealing.`,
        'Ready to knit your custom Ugly Git Sweater (.png) or deploy this agent on your own Fly.io Sprite for overnight Draft PRs.',
      ],
    },
    repos,
    rounds,
    warnings: warnings.map((w) => redactText(w)),
    exhibits,
  };

  assertNoRawSecrets(JSON.stringify(report));
  return report;
}
