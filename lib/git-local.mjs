import { execFileSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { normalizeCommit } from './schema.mjs';

const GIT_TIMEOUT_MS = 15_000;
const GIT_MAX_BUFFER = 16 * 1024 * 1024;
const MAX_PATCH_BYTES = 12 * 1024;
const RECORD_SEP = '\x1e';
const FIELD_SEP = '\x1f';

function runGit(repoDir, args) {
  return execFileSync('git', ['-C', repoDir, ...args], {
    encoding: 'utf8',
    timeout: GIT_TIMEOUT_MS,
    maxBuffer: GIT_MAX_BUFFER,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
}

function capUtf8(text, maxBytes) {
  const buf = Buffer.from(String(text || ''), 'utf8');
  if (buf.byteLength <= maxBytes) return String(text || '');
  let end = maxBytes;
  while (end > 0 && (buf[end] & 0xc0) === 0x80) end -= 1;
  return buf.subarray(0, end).toString('utf8');
}

function inferRepoSlug(repoDir) {
  try {
    const remote = runGit(repoDir, ['config', '--get', 'remote.origin.url']).trim();
    const match = remote.match(
      /(?:github\.com[:/])([A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?\/[A-Za-z0-9_.-]{1,100}?)(?:\.git)?$/i,
    );
    if (match) return match[1];
  } catch {
    // Local repo may not have a GitHub remote; fall back cleanly.
  }
  const folder = basename(resolve(repoDir)).replace(/[^A-Za-z0-9_.-]+/g, '-').slice(0, 60) || 'repo';
  return `local/${folder}`;
}

function inferDefaultBranch(repoDir) {
  try {
    const branch = runGit(repoDir, ['symbolic-ref', '--short', 'HEAD']).trim();
    if (branch) return branch;
  } catch {
    // Detached HEAD
  }
  return 'main';
}

function parseNameStatus(rawText) {
  const statusMap = new Map();
  for (const line of rawText.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    const code = parts[0]?.[0];
    if (!code) continue;
    const filePath = code === 'R' || code === 'C' ? parts[2] : parts[1];
    if (!filePath) continue;
    const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
    const status =
      code === 'A'
        ? 'added'
        : code === 'D'
          ? 'removed'
          : code === 'R'
            ? 'renamed'
            : 'modified';
    statusMap.set(normalized, status);
  }
  return statusMap;
}

function parseNumstat(rawText) {
  const stats = new Map();
  for (const line of rawText.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    if (parts.length < 3) continue;
    const additions = parts[0] === '-' ? 0 : Number(parts[0]) || 0;
    const deletions = parts[1] === '-' ? 0 : Number(parts[1]) || 0;
    let filePath = parts.slice(2).join('\t');
    // Handle rename format: dir/{old => new}/file or old => new
    if (filePath.includes(' => ')) {
      filePath = filePath.replace(/\{[^{}]*? => ([^{}]*?)\}/g, '$1');
      if (filePath.includes(' => ')) {
        filePath = filePath.split(' => ').pop();
      }
    }
    const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
    stats.set(normalized, { additions, deletions });
  }
  return stats;
}

function parsePatchByFile(rawDiff) {
  const patches = new Map();
  if (!rawDiff) return patches;
  const sections = rawDiff.split(/^diff --git /m);
  for (const section of sections.slice(1)) {
    const firstLineEnd = section.indexOf('\n');
    const headerLine = firstLineEnd >= 0 ? section.slice(0, firstLineEnd) : section;
    const match = headerLine.match(/^a\/(.+?) b\/(.+)$/);
    if (!match) continue;
    const targetPath = match[2].replace(/^"|"$/g, '').replace(/\\/g, '/').replace(/^\/+/, '');
    const body = firstLineEnd >= 0 ? section.slice(firstLineEnd + 1) : '';
    const hunkStart = body.indexOf('@@');
    const relevant = hunkStart >= 0 ? body.slice(hunkStart) : body;
    patches.set(targetPath, capUtf8(relevant, MAX_PATCH_BYTES));
  }
  return patches;
}

/**
 * Inspect committed Git history of a local repository checkout (strictly read-only).
 * Never mutates the working tree, index, or refs.
 *
 * @param {string} repoPath
 * @param {{ maxCommits?: number, repoSlug?: string, includePatch?: boolean }} [options]
 */
export function inspectLocalRepo(
  repoPath,
  { maxCommits = 60, repoSlug, includePatch = true } = {},
) {
  const resolved = resolve(String(repoPath || ''));
  if (!existsSync(resolved) || !statSync(resolved).isDirectory()) {
    throw new Error(`Local repository path does not exist or is not a directory: ${repoPath}`);
  }
  let topLevel;
  try {
    topLevel = runGit(resolved, ['rev-parse', '--show-toplevel']).trim();
  } catch {
    throw new Error(`Path is not a valid Git repository: ${repoPath}`);
  }

  const limit = Math.max(1, Math.min(250, Number(maxCommits) || 60));
  const slug = repoSlug || inferRepoSlug(topLevel);
  const defaultBranch = inferDefaultBranch(topLevel);
  const url = slug.startsWith('local/') ? null : `https://github.com/${slug}`;

  let rawLog = '';
  try {
    rawLog = runGit(topLevel, [
      'log',
      '-n',
      String(limit),
      `--format=${RECORD_SEP}%H${FIELD_SEP}%P${FIELD_SEP}%an${FIELD_SEP}%aI${FIELD_SEP}%B`,
    ]);
  } catch {
    // Empty repository with no commits yet
    return {
      repo: slug,
      url,
      defaultBranch,
      localPath: topLevel,
      commitsInspected: 0,
      commits: [],
    };
  }

  const entries = rawLog.split(RECORD_SEP).filter((chunk) => chunk.trim().length > 0);
  const commits = [];

  for (const entry of entries) {
    const parts = entry.split(FIELD_SEP);
    if (parts.length < 5) continue;
    const sha = parts[0].trim();
    if (!/^[a-f0-9]{40}$/i.test(sha)) continue;
    const parents = parts[1].trim().split(/\s+/).filter(Boolean);
    const author = parts[2].trim() || 'autor';
    const date = parts[3].trim();
    const message = parts.slice(4).join(FIELD_SEP).trim();
    const isMerge = parents.length > 1;

    const statusOut = runGit(topLevel, [
      'diff-tree',
      '--no-commit-id',
      '--name-status',
      '-r',
      '--root',
      '-M',
      sha,
    ]);
    const numstatOut = runGit(topLevel, [
      'diff-tree',
      '--no-commit-id',
      '--numstat',
      '-r',
      '--root',
      '-M',
      sha,
    ]);

    const statusMap = parseNameStatus(statusOut);
    const numstatMap = parseNumstat(numstatOut);
    let patchMap = new Map();
    if (includePatch && !isMerge) {
      try {
        const diffOut = runGit(topLevel, [
          'show',
          '--format=',
          '--unified=2',
          '--no-color',
          '--no-ext-diff',
          sha,
        ]);
        patchMap = parsePatchByFile(diffOut);
      } catch {
        patchMap = new Map();
      }
    }

    const allPaths = new Set([...statusMap.keys(), ...numstatMap.keys()]);
    const files = [];
    for (const filePath of allPaths) {
      const stat = numstatMap.get(filePath) || { additions: 0, deletions: 0 };
      files.push({
        path: filePath,
        status: statusMap.get(filePath) || 'modified',
        additions: stat.additions,
        deletions: stat.deletions,
        patch: patchMap.get(filePath) || '',
      });
    }

    commits.push(
      normalizeCommit({
        repo: slug,
        sha,
        author,
        date,
        message,
        isMerge,
        files,
      }),
    );
  }

  return {
    repo: slug,
    url,
    defaultBranch,
    localPath: topLevel,
    commitsInspected: commits.length,
    commits,
  };
}
