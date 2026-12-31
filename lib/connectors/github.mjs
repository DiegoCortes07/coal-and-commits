import { CONNECTOR_STATUS, normalizeCommit, toZonedIso } from '../schema.mjs';
import { buildGatewayUrl, gatewayRequest, resolveConnector } from './sprite.mjs';

const PAGE_SIZE = 100;
const PAGE_LIMIT = 3;
const MAX_PATCH_BYTES = 12 * 1024;
const GITHUB_ACCEPT = 'application/vnd.github+json';
const SHA_RE = /^[a-f0-9]{40}$/i;

function validLogin(login) {
  return typeof login === 'string' && /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(login);
}

function validRepo(repo) {
  if (typeof repo !== 'string') return false;
  const parts = repo.split('/');
  return (
    parts.length === 2 &&
    validLogin(parts[0]) &&
    /^[A-Za-z0-9_.-]{1,100}$/.test(parts[1]) &&
    parts[1] !== '.' &&
    parts[1] !== '..'
  );
}

function safeOwnedPublicRepo(value, login) {
  return Boolean(
    value &&
      value.private === false &&
      value.fork === false &&
      value.archived === false &&
      (value.visibility === 'public' || value.visibility === undefined) &&
      value.owner?.type === 'User' &&
      typeof value.full_name === 'string' &&
      validRepo(value.full_name) &&
      typeof value.owner?.login === 'string' &&
      value.owner.login.toLowerCase() === login.toLowerCase() &&
      value.full_name.split('/')[0].toLowerCase() === login.toLowerCase(),
  );
}

function truncateUtf8(str, maxBytes) {
  if (typeof str !== 'string' || !str) return '';
  if (Buffer.byteLength(str, 'utf8') <= maxBytes) return str;
  const buf = Buffer.from(str, 'utf8');
  let end = maxBytes;
  // Avoid cutting inside a multi-byte UTF-8 sequence.
  while (end > 0 && (buf[end] & 0xc0) === 0x80) {
    end -= 1;
  }
  return buf.subarray(0, end).toString('utf8');
}

function preserveValidDate(rawDate) {
  if (typeof rawDate !== 'string') return null;
  const trimmed = rawDate.trim();
  if (!trimmed || !Number.isFinite(Date.parse(trimmed))) return null;
  return trimmed;
}

async function githubGetJson(gateway, path, query, requestFn) {
  const url = buildGatewayUrl(gateway, path, query);
  const res = await gatewayRequest(
    url,
    {
      method: 'GET',
      headers: {
        accept: GITHUB_ACCEPT,
        'x-github-api-version': '2022-11-28',
      },
    },
    requestFn,
  );
  return res.json();
}

/**
 * Scan public owned non-fork non-archived GitHub repositories strictly through
 * the Sprites 2 GitHub connector gateway (GET-only, zero tokens in Sprite).
 */
export async function scanGitHubViaSprite(
  { repo, maxRepos = 8, maxCommitsPerRepo = 40, includePatch = true, timeZone = null } = {},
  { discover, request = fetch } = {},
) {
  if (repo !== undefined && !validRepo(repo)) {
    throw new Error('Repository must be an explicit owner/name value.');
  }

  const repoLimit = Math.max(1, Math.min(50, Math.floor(Number(maxRepos) || 8)));
  const commitLimit = Math.max(1, Math.min(100, Math.floor(Number(maxCommitsPerRepo) || 40)));

  const { connector, gateway } = await resolveConnector('github', discover);
  if (connector.status !== CONNECTOR_STATUS.CONNECTED || !gateway) {
    throw new Error(
      `GitHub connector unavailable (${connector.status}). Check the Sprites 2 GitHub connection.`,
    );
  }

  let user;
  try {
    user = await githubGetJson(gateway, '/user', {}, request);
  } catch {
    throw new Error('GitHub connector request failed while verifying connected user.');
  }
  const login = user?.login;
  if (!validLogin(login)) {
    throw new Error('GitHub connector returned an invalid authenticated login.');
  }

  const resolvedConnector = {
    ...connector,
    account: connector.account || login,
  };

  const warnings = [];
  let candidates = [];

  if (repo) {
    const [owner, name] = repo.split('/');
    if (owner.toLowerCase() !== login.toLowerCase()) {
      throw new Error('Repository must be owned by the connected GitHub login.');
    }
    let single;
    try {
      single = await githubGetJson(
        gateway,
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`,
        {},
        request,
      );
    } catch {
      throw new Error('GitHub connector request failed while reading repository metadata.');
    }
    if (!safeOwnedPublicRepo(single, login) || single.full_name.toLowerCase() !== repo.toLowerCase()) {
      throw new Error('Repository must be public, owned by the user, non-fork, and not archived.');
    }
    candidates = [single];
  } else {
    const seen = new Set();
    for (let page = 1; page <= PAGE_LIMIT; page += 1) {
      let listed;
      try {
        listed = await githubGetJson(
          gateway,
          '/user/repos',
          {
            affiliation: 'owner',
            visibility: 'public',
            sort: 'pushed',
            direction: 'desc',
            per_page: PAGE_SIZE,
            page,
          },
          request,
        );
      } catch {
        throw new Error('GitHub connector request failed while listing repositories.');
      }
      if (!Array.isArray(listed)) {
        throw new Error('GitHub connector returned an invalid repository list.');
      }

      for (const item of listed) {
        if (!safeOwnedPublicRepo(item, login)) continue;
        const key = item.full_name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        candidates.push(item);
      }

      if (listed.length < PAGE_SIZE) break;
      if (page === PAGE_LIMIT) {
        warnings.push('Repository discovery stopped at the 300 most recent entries.');
      }
    }

    if (candidates.length > repoLimit) {
      warnings.push(
        `Curation limited to the ${repoLimit} most recently pushed public repositories.`,
      );
      candidates = candidates.slice(0, repoLimit);
    }
  }

  const repos = [];
  for (const candidate of candidates) {
    const [owner, name] = candidate.full_name.split('/');
    const basePath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;

    let commitList;
    try {
      commitList = await githubGetJson(
        gateway,
        `${basePath}/commits`,
        { per_page: commitLimit },
        request,
      );
    } catch {
      warnings.push(`${candidate.full_name}: could not list commits; repository skipped.`);
      continue;
    }

    if (!Array.isArray(commitList)) {
      warnings.push(`${candidate.full_name}: invalid commit list response; repository skipped.`);
      continue;
    }

    const commits = [];
    for (const item of commitList.slice(0, commitLimit)) {
      const sha = item?.sha;
      if (typeof sha !== 'string' || !SHA_RE.test(sha)) continue;

      let detail;
      try {
        detail = await githubGetJson(gateway, `${basePath}/commits/${sha}`, {}, request);
      } catch {
        warnings.push(`${candidate.full_name}@${sha.slice(0, 7)}: could not read commit details.`);
        continue;
      }

      const rawDate =
        preserveValidDate(detail?.commit?.author?.date) ??
        preserveValidDate(item?.commit?.author?.date) ??
        preserveValidDate(detail?.commit?.committer?.date);
      if (!rawDate) continue;

      const author =
        (validLogin(detail?.author?.login) ? detail.author.login : null) ??
        detail?.commit?.author?.name ??
        item?.commit?.author?.name ??
        login;

      const files = Array.isArray(detail?.files)
        ? detail.files
            .filter((f) => f && typeof f.filename === 'string' && f.filename.trim())
            .map((f) => ({
              path: f.filename,
              status: typeof f.status === 'string' ? f.status : 'modified',
              additions: Number.isFinite(Number(f.additions)) ? Math.max(0, Number(f.additions)) : 0,
              deletions: Number.isFinite(Number(f.deletions)) ? Math.max(0, Number(f.deletions)) : 0,
              patch: includePatch && typeof f.patch === 'string' ? truncateUtf8(f.patch, MAX_PATCH_BYTES) : '',
            }))
        : [];

      const parents = Array.isArray(detail?.parents)
        ? detail.parents
        : Array.isArray(item?.parents)
          ? item.parents
          : [];

      commits.push(
        normalizeCommit({
          repo: candidate.full_name,
          sha,
          author,
          date: toZonedIso(rawDate, timeZone),
          message: detail?.commit?.message ?? item?.commit?.message ?? '',
          additions: detail?.stats?.additions,
          deletions: detail?.stats?.deletions,
          files,
          isMerge: parents.length > 1,
        }),
      );
    }

    repos.push({
      repo: candidate.full_name,
      url: `https://github.com/${candidate.full_name}`,
      defaultBranch:
        typeof candidate.default_branch === 'string' && candidate.default_branch
          ? candidate.default_branch
          : 'main',
      commitsInspected: commits.length,
      commits,
    });
  }

  return {
    login,
    connector: resolvedConnector,
    reposScanned: repos.length,
    warnings,
    repos,
  };
}

const SAFE_PR_BRANCH_RE = /^coal-commits\/[a-z0-9][a-z0-9._-]{2,64}$/;
const SAFE_DEFAULT_BRANCH_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,127}$/;

function assertSafeDraftPrBranch(branch) {
  if (typeof branch !== 'string') {
    throw new Error('Unsafe PR branch: branch must be a string starting with coal-commits/.');
  }
  const trimmed = branch.trim();
  if (
    trimmed !== branch ||
    trimmed === 'main' ||
    trimmed === 'master' ||
    trimmed.toUpperCase() === 'HEAD' ||
    trimmed.includes('..') ||
    trimmed.includes('//') ||
    trimmed.includes('\\') ||
    !SAFE_PR_BRANCH_RE.test(trimmed)
  ) {
    throw new Error(
      `Refusing unsafe PR branch "${String(branch).slice(0, 64)}". Only coal-commits/* branches are permitted.`,
    );
  }
  return trimmed;
}

function validateSafeRepoFilePath(rawPath) {
  if (typeof rawPath !== 'string' || !rawPath.trim()) {
    throw new Error('Operation path must be a non-empty relative file path.');
  }
  const normalized = rawPath.replace(/\\/g, '/').trim();
  if (
    normalized.startsWith('/') ||
    normalized.endsWith('/') ||
    normalized.includes('..') ||
    normalized.includes('//') ||
    /[\r\n\0]/.test(normalized) ||
    normalized === '.git' ||
    normalized.startsWith('.git/')
  ) {
    throw new Error(`Unsafe repository file path rejected: "${normalized.slice(0, 80)}".`);
  }
  return normalized;
}

function encodeContentPath(relPath) {
  return relPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

async function githubWriteJson(gateway, method, path, payload, requestFn, query = {}) {
  const url = buildGatewayUrl(gateway, path, query);
  const res = await gatewayRequest(
    url,
    {
      method,
      headers: {
        accept: GITHUB_ACCEPT,
        'content-type': 'application/json',
        'x-github-api-version': '2022-11-28',
      },
      body: JSON.stringify(payload),
    },
    requestFn,
  );
  return res.json();
}

/**
 * Create a safe `coal-commits/*` branch, apply file operations, and open a Draft PR
 * strictly through the Sprites 2 GitHub gateway (zero tokens on disk, never touches main).
 */
export async function proposeDraftPrViaSprite(
  { repo, defaultBranch = 'main', branch, title, body, operations, summary } = {},
  { discover, request = fetch } = {},
) {
  if (!validRepo(repo)) {
    throw new Error('Repository must be an explicit owner/name value.');
  }

  const safeBranch = assertSafeDraftPrBranch(branch);
  const safeBase =
    typeof defaultBranch === 'string' &&
    SAFE_DEFAULT_BRANCH_RE.test(defaultBranch) &&
    !defaultBranch.includes('..') &&
    !defaultBranch.includes('//')
      ? defaultBranch
      : null;
  if (!safeBase) {
    throw new Error('Invalid defaultBranch value.');
  }

  if (typeof title !== 'string' || !title.trim()) {
    throw new Error('Draft PR title must be a non-empty string.');
  }
  if (!Array.isArray(operations) || operations.length === 0) {
    throw new Error('At least one safe file operation is required to propose a Draft PR.');
  }

  const validatedOps = operations.map((op) => {
    const type = op?.type;
    if (type !== 'upsert-file' && type !== 'delete-file') {
      throw new Error(`Unsupported PR file operation type: ${String(type)}`);
    }
    const path = validateSafeRepoFilePath(op.path);
    if (type === 'upsert-file' && typeof op.content !== 'string') {
      throw new Error(`upsert-file operation for "${path}" requires string content.`);
    }
    return {
      type,
      path,
      content: op.content,
      message:
        typeof op.message === 'string' && op.message.trim()
          ? op.message.trim()
          : type === 'delete-file'
            ? `chore(coal-commits): remove ${path}`
            : `chore(coal-commits): update ${path}`,
    };
  });

  const { connector, gateway } = await resolveConnector('github', discover);
  if (connector.status !== CONNECTOR_STATUS.CONNECTED || !gateway) {
    throw new Error(
      `GitHub connector unavailable (${connector.status}). Check the Sprites 2 GitHub connection.`,
    );
  }

  const [owner, name] = repo.split('/');
  const basePath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
  const encodedBaseBranch = encodeContentPath(safeBase);

  // 1. Resolve base branch HEAD SHA
  const refData = await githubGetJson(
    gateway,
    `${basePath}/git/ref/heads/${encodedBaseBranch}`,
    {},
    request,
  );
  const baseSha = refData?.object?.sha;
  if (typeof baseSha !== 'string' || !SHA_RE.test(baseSha)) {
    throw new Error(`Could not resolve base branch SHA for ${repo}@${safeBase}.`);
  }

  // 2. Create isolated coal-commits/* branch ref from base SHA
  await githubWriteJson(
    gateway,
    'POST',
    `${basePath}/git/refs`,
    {
      ref: `refs/heads/${safeBranch}`,
      sha: baseSha,
    },
    request,
  );

  // 3. Apply each file operation exclusively on the new coal-commits/* branch
  const filesChanged = [];
  for (const op of validatedOps) {
    const encodedPath = encodeContentPath(op.path);
    const contentEndpoint = `${basePath}/contents/${encodedPath}`;

    if (op.type === 'upsert-file') {
      let existingSha = null;
      try {
        const existing = await githubGetJson(
          gateway,
          contentEndpoint,
          { ref: safeBranch },
          request,
        );
        if (typeof existing?.sha === 'string' && existing.sha) {
          existingSha = existing.sha;
        }
      } catch (err) {
        if (err?.status !== 404) throw err;
      }

      const putPayload = {
        message: op.message,
        content: Buffer.from(op.content, 'utf8').toString('base64'),
        branch: safeBranch,
      };
      if (existingSha) putPayload.sha = existingSha;

      await githubWriteJson(gateway, 'PUT', contentEndpoint, putPayload, request);
      filesChanged.push(op.path);
    } else if (op.type === 'delete-file') {
      const existing = await githubGetJson(
        gateway,
        contentEndpoint,
        { ref: safeBranch },
        request,
      );
      const existingSha = existing?.sha;
      if (typeof existingSha !== 'string' || !existingSha) {
        throw new Error(`Cannot delete "${op.path}": missing file SHA on branch ${safeBranch}.`);
      }

      await githubWriteJson(
        gateway,
        'DELETE',
        contentEndpoint,
        {
          message: op.message,
          sha: existingSha,
          branch: safeBranch,
        },
        request,
      );
      filesChanged.push(op.path);
    }
  }

  // 4. Open Draft Pull Request (ALWAYS draft: true)
  const prData = await githubWriteJson(
    gateway,
    'POST',
    `${basePath}/pulls`,
    {
      title: title.trim(),
      head: safeBranch,
      base: safeBase,
      body: typeof body === 'string' ? body : '',
      draft: true,
    },
    request,
  );

  return {
    status: 'draft-pr-open',
    branch: safeBranch,
    prNumber: prData?.number ?? null,
    prUrl: prData?.html_url ?? null,
    title: prData?.title || title.trim(),
    summary: summary || title.trim(),
    filesChanged: [...new Set(filesChanged)],
    createdAt: prData?.created_at || new Date().toISOString(),
  };
}
