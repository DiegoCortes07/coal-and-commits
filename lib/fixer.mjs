/**
 * Autonomous Overnight Safe-Fix & Draft PR Proposer for «Coal & Commits».
 *
 * Generates deterministic, zero-risk fix plans and unified diff previews from
 * curated exhibits, and opens Draft PRs ONLY on `coal-commits/*` branches in
 * explicitly allowlisted repositories via the Sprites 2 GitHub gateway.
 * Never touches `main`/`master` directly and never quotes or stores raw secrets.
 */

import { createHash } from 'node:crypto';
import { redactText, assertNoRawSecrets } from './redact.mjs';
import { proposeDraftPrViaSprite } from './connectors/github.mjs';

export const ALLOWED_BRANCH_PREFIX = 'coal-commits/';

const SAFE_PR_BRANCH_RE = /^coal-commits\/[a-z0-9][a-z0-9._-]{2,64}$/;
const REPO_SLUG_RE =
  /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?\/[A-Za-z0-9_.-]{1,100}$/;

const GHOST_GITIGNORE_RULES = Object.freeze([
  '# Coal & Commits: prevent ghost backup files from entering Git',
  '*_old.*',
  '*_final_v2.*',
  '*_final_final*',
  '*_backup.*',
  '*.bak',
  '*.orig',
]);

const VAULT_GITIGNORE_RULES = Object.freeze([
  '# Coal & Commits Vault Guard: never commit credentials or private keys',
  '.env',
  '.env.*',
  '!.env.example',
  '*.pem',
  '*.key',
  'credentials.json',
]);

const SECRET_GUARD_WORKFLOW = `name: Coal & Commits Secret Guard

on:
  push:
  pull_request:

permissions:
  contents: read

jobs:
  secret-scan:
    name: Block accidental secrets
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - name: Scan with Gitleaks
        uses: gitleaks/gitleaks-action@v2
        env:
          GITHUB_TOKEN: \${{ secrets.GITHUB_TOKEN }}
`;

/**
 * Return true ONLY for safe `coal-commits/<slug>` branches.
 * Explicitly rejects `main`, `master`, `HEAD`, `..`, `//`, and unsafe characters.
 */
export function isSafePrBranch(branch) {
  if (typeof branch !== 'string') return false;
  const trimmed = branch.trim();
  if (trimmed !== branch) return false;
  if (
    trimmed === 'main' ||
    trimmed === 'master' ||
    trimmed.toUpperCase() === 'HEAD' ||
    trimmed.includes('..') ||
    trimmed.includes('//') ||
    trimmed.includes('\\') ||
    trimmed.endsWith('.') ||
    trimmed.endsWith('.lock')
  ) {
    return false;
  }
  return SAFE_PR_BRANCH_RE.test(trimmed);
}

/**
 * Case-insensitive exact `owner/repo` match against an explicit allowlist.
 * Returns `false` whenever the allowlist is empty or missing.
 */
export function isRepoAuthorizedForPr(repo, allowlist) {
  if (typeof repo !== 'string') return false;
  const normalizedRepo = repo.trim();
  if (!REPO_SLUG_RE.test(normalizedRepo)) return false;
  const parts = normalizedRepo.split('/');
  if (parts[1] === '.' || parts[1] === '..') return false;

  const entries = Array.isArray(allowlist)
    ? allowlist
    : allowlist instanceof Set
      ? [...allowlist]
      : [];
  if (entries.length === 0) return false;

  const target = normalizedRepo.toLowerCase();
  return entries.some(
    (item) => typeof item === 'string' && REPO_SLUG_RE.test(item.trim()) && item.trim().toLowerCase() === target,
  );
}

function normalizeRelPath(raw) {
  const cleaned = String(raw || '').replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (
    !cleaned ||
    cleaned.includes('..') ||
    cleaned.includes('//') ||
    cleaned.endsWith('/') ||
    /[\r\n\0]/.test(cleaned) ||
    cleaned === '.git' ||
    cleaned.startsWith('.git/')
  ) {
    return null;
  }
  return cleaned;
}

function makeShortDeterministicSlug(seed, prefix) {
  const hash = createHash('sha256')
    .update(String(seed || 'exhibit'), 'utf8')
    .digest('hex')
    .slice(0, 8);
  const safePrefix = String(prefix || 'fix')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  const candidate = `${ALLOWED_BRANCH_PREFIX}${safePrefix || 'fix'}-${hash}`;
  return isSafePrBranch(candidate) ? candidate : `${ALLOWED_BRANCH_PREFIX}night-fix-${hash}`;
}

function mergeGitignoreLines(existingContent, rulesToAdd) {
  const existing = typeof existingContent === 'string' ? existingContent : '';
  const existingLines = new Set(
    existing
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean),
  );

  const missing = rulesToAdd.filter((line) => {
    const trimmed = line.trim();
    if (!trimmed) return false;
    if (trimmed.startsWith('#')) {
      return !existingLines.has(trimmed);
    }
    return !existingLines.has(trimmed);
  });

  const base = existing ? (existing.endsWith('\n') ? existing : `${existing}\n`) : '';
  const addedBlock = missing.length > 0 ? `${base ? '\n' : ''}${missing.join('\n')}\n` : '';
  return {
    content: base + addedBlock,
    addedLines: missing,
    hadExisting: existing.length > 0,
  };
}

function formatAddFileDiff(path, content) {
  const lines = content.replace(/\n$/, '').split('\n');
  return [
    `diff --git a/${path} b/${path}`,
    'new file mode 100644',
    '--- /dev/null',
    `+++ b/${path}`,
    `@@ -0,0 +1,${lines.length} @@`,
    ...lines.map((l) => `+${l}`),
  ].join('\n');
}

function formatAppendFileDiff(path, addedLines, hadExisting) {
  if (!hadExisting) {
    return formatAddFileDiff(path, `${addedLines.join('\n')}\n`);
  }
  return [
    `diff --git a/${path} b/${path}`,
    `--- a/${path}`,
    `+++ b/${path}`,
    `@@ -1,0 +1,${addedLines.length} @@`,
    ...addedLines.map((l) => `+${l}`),
  ].join('\n');
}

function formatDeleteFileDiff(path) {
  return [
    `diff --git a/${path} b/${path}`,
    'deleted file mode 100644',
    `--- a/${path}`,
    '+++ /dev/null',
    '@@ -1 +0,0 @@',
    `-// Ghost copy removed cleanly by Coal & Commits (${path})`,
  ].join('\n');
}

function buildPrTemplateForWing(wing, repo, safeFiles) {
  const fileNote = safeFiles.length > 0 ? safeFiles.slice(0, 4).join(', ') : 'affected modules';
  const wingSpecific = {
    'gran-commit-unico': {
      heading: 'Atomic Commit & PR Size Guardrail',
      focus: `Triggered by monolithic history churn touching \`${fileNote}\` in \`${repo}\`.`,
      checks: [
        '- [ ] PR stays scoped to one logical intent (target <= 400 changed lines).',
        '- [ ] Commit messages follow Conventional Commits (`type(scope): imperative summary`) and avoid vague labels (`update`, `wip`, `changes`).',
        '- [ ] Refactors, formatting, and behavior changes are split into reviewable commits.',
      ],
    },
    'fix-eterno': {
      heading: 'Local Verification & Squash Guardrail',
      focus: `Triggered by consecutive retry commits touching \`${fileNote}\` in \`${repo}\`.`,
      checks: [
        '- [ ] Targeted tests and linter passed locally before pushing.',
        '- [ ] Trial commits (`fix2`, `typo`, `pls work`) were squashed or marked for Squash & Merge.',
        '- [ ] Regression test added for the root cause.',
      ],
    },
    'madrugada-panico': {
      heading: 'Daylight Review & Rollback Guardrail',
      focus: `Triggered by late-night commits (01:00–05:30 local time) touching \`${fileNote}\` in \`${repo}\`.`,
      checks: [
        '- [ ] Reviewed in daylight with fresh eyes before merging to `main`.',
        '- [ ] Rollback command or feature flag kill-switch is documented below.',
        '- [ ] Regression test covers the exact incident trigger.',
      ],
    },
    'borrar-y-pegar': {
      heading: 'Smoke Test & Pendulum Prevention Guardrail',
      focus: `Triggered by delete/revert pendulum churn touching \`${fileNote}\` in \`${repo}\`.`,
      checks: [
        '- [ ] Smoke tests ran on this branch before deleting or restoring critical modules.',
        '- [ ] If reverting, the root cause and verification plan before re-landing are documented.',
        '- [ ] Feature flag or preview branch considered for risky toggles.',
      ],
    },
  };

  const spec = wingSpecific[wing] || {
    heading: 'Coal & Commits Engineering Guardrail',
    focus: `Tailored review checklist for \`${repo}\` (${fileNote}).`,
    checks: [
      '- [ ] Changes are scoped, tested locally, and ready for review.',
      '- [ ] No temporary copies, secrets, or untested hotfixes included.',
    ],
  };

  return [
    `## ${spec.heading}`,
    '',
    spec.focus,
    '',
    '### Summary',
    '- What changed and why:',
    '',
    '### Pre-Merge Checklist',
    ...spec.checks,
    '',
  ].join('\n');
}

/**
 * Generate a deterministic, zero-risk fix plan with real file operations and unified diff preview.
 */
export function planSafeFixForExhibit(exhibit, repoContext = {}) {
  if (!exhibit || typeof exhibit !== 'object') {
    throw new Error('An exhibit object is required to plan a safe fix.');
  }

  const wing = String(exhibit.wing || 'gran-commit-unico');
  const repo = redactText(String(exhibit.evidence?.repo || 'local/repo'));
  const rawFiles = Array.isArray(exhibit.evidence?.files) ? exhibit.evidence.files : [];
  const safeFiles = rawFiles.map(normalizeRelPath).filter(Boolean);
  const referencedSet = new Set(
    (Array.isArray(repoContext?.referencedPaths)
      ? repoContext.referencedPaths
      : repoContext?.referencedPaths instanceof Set
        ? [...repoContext.referencedPaths]
        : []
    )
      .map(normalizeRelPath)
      .filter(Boolean),
  );

  const operations = [];
  const diffChunks = [];
  let branch;
  let title;
  let summary;
  let body;

  if (wing === 'archivo-inmortal') {
    const deletable = safeFiles.filter((filePath) => !referencedSet.has(filePath)).slice(0, 5);
    const skippedReferenced = safeFiles.filter((filePath) => referencedSet.has(filePath));

    for (const ghostPath of deletable) {
      operations.push({
        type: 'delete-file',
        path: ghostPath,
        message: `chore(hygiene): remove ghost copy ${ghostPath}`,
      });
      diffChunks.push(formatDeleteFileDiff(ghostPath));
    }

    const merged = mergeGitignoreLines(repoContext?.existingGitignore || '', GHOST_GITIGNORE_RULES);
    const effectiveLines = merged.addedLines.length > 0 ? merged.addedLines : GHOST_GITIGNORE_RULES;
    operations.push({
      type: 'upsert-file',
      path: '.gitignore',
      content: merged.content || `${GHOST_GITIGNORE_RULES.join('\n')}\n`,
      message: 'chore(hygiene): ignore ghost backup copy suffixes in .gitignore',
    });
    diffChunks.push(formatAppendFileDiff('.gitignore', effectiveLines, merged.hadExisting));

    branch = makeShortDeterministicSlug(exhibit.id || `${repo}:${safeFiles[0] || 'ghost'}`, 'night-fix-ghost');
    title =
      deletable.length > 0
        ? `chore(hygiene): retire ${deletable.length} ghost file(s) & guard .gitignore`
        : 'chore(hygiene): add ghost-file .gitignore guardrails';
    summary =
      deletable.length > 0
        ? `Removes ${deletable.length} unreferenced ghost copy file(s) (${deletable.slice(0, 2).join(', ')}) and adds backup-suffix rules to .gitignore.`
        : `Leaves ${skippedReferenced.length} referenced file(s) untouched and adds backup-suffix rules to .gitignore.`;
    body = [
      '## Coal & Commits · Overnight Safe-Fix Draft PR',
      '',
      `Prepared automatically for exhibit \`${redactText(exhibit.id || 'archivo-inmortal')}\` (**The File That Never Sleeps**).`,
      '',
      '### Changes',
      ...(deletable.length > 0
        ? deletable.map((p) => `- Remove unreferenced ghost copy: \`${p}\``)
        : ['- No files deleted because candidate paths are still referenced in the repository.']),
      '- Add `.gitignore` rules (`*_old.*`, `*_final_v2.*`, `*_backup.*`, `*.bak`) so future duplicates stay out of Git.',
      '',
      '> Opened as a **Draft PR** on an isolated `coal-commits/*` branch. Review and merge when ready.',
    ].join('\n');
  } else if (wing === 'boveda-censurada') {
    const merged = mergeGitignoreLines(repoContext?.existingGitignore || '', VAULT_GITIGNORE_RULES);
    const effectiveLines = merged.addedLines.length > 0 ? merged.addedLines : VAULT_GITIGNORE_RULES;

    operations.push({
      type: 'upsert-file',
      path: '.gitignore',
      content: merged.content || `${VAULT_GITIGNORE_RULES.join('\n')}\n`,
      message: 'security(vault-guard): ignore .env files, private keys, and credentials.json',
    });
    diffChunks.push(formatAppendFileDiff('.gitignore', effectiveLines, merged.hadExisting));

    operations.push({
      type: 'upsert-file',
      path: '.github/workflows/secret-guard.yml',
      content: SECRET_GUARD_WORKFLOW,
      message: 'security(vault-guard): add automated secret-scanning CI workflow',
    });
    diffChunks.push(formatAddFileDiff('.github/workflows/secret-guard.yml', SECRET_GUARD_WORKFLOW));

    const sealLabel = redactText(String(exhibit.evidence?.shortSha || exhibit.evidence?.sha || 'SEALED'));
    branch = makeShortDeterministicSlug(exhibit.id || `${repo}:${sealLabel}`, 'vault-guard');
    title = 'security(vault-guard): ignore secret files & add secret-guard CI workflow';
    summary =
      'Adds .env/*.pem/*.key/credentials.json rules to .gitignore and installs .github/workflows/secret-guard.yml (never touches Git history or quotes secrets).';
    body = [
      '## Coal & Commits · Vault Prevention Draft PR',
      '',
      `Prepared for sealed Vault record \`${sealLabel}\` (**The Redacted Vault**).`,
      'This Draft PR **never rewrites Git history** and **never quotes sensitive values**.',
      '',
      '### Preventive Guardrails Added',
      '- Update `.gitignore` to block `.env`, `.env.*` (allowing `!.env.example`), `*.pem`, `*.key`, and `credentials.json`.',
      '- Add `.github/workflows/secret-guard.yml` to scan pushes and pull requests automatically.',
      '',
      '### Required Manual Follow-Up',
      '1. Rotate any exposed credential with its provider immediately.',
      '2. Scrub compromised commits from Git history locally (`git filter-repo`).',
    ].join('\n');
  } else {
    const templateContent = buildPrTemplateForWing(wing, repo, safeFiles);
    operations.push({
      type: 'upsert-file',
      path: '.github/pull_request_template.md',
      content: templateContent,
      message: `chore(guardrail): add pull request checklist for ${wing}`,
    });
    diffChunks.push(formatAddFileDiff('.github/pull_request_template.md', templateContent));

    branch = makeShortDeterministicSlug(exhibit.id || `${repo}:${wing}`, `guardrail-${wing}`);
    title = `chore(guardrail): add tailored PR checklist (${wing})`;
    summary = `Adds .github/pull_request_template.md tailored to ${wing} covering ${safeFiles.slice(0, 2).join(', ') || repo}.`;
    body = [
      '## Coal & Commits · Overnight Guardrail Draft PR',
      '',
      `Prepared for exhibit \`${redactText(exhibit.id || wing)}\` in \`${repo}\`.`,
      '',
      '### Changes',
      '- Add `.github/pull_request_template.md` with a targeted pre-merge checklist.',
      '',
      '> Opened as a **Draft PR** on an isolated `coal-commits/*` branch.',
    ].join('\n');
  }

  const filesChanged = [...new Set(operations.map((op) => op.path))];
  const plan = {
    exhibitId: exhibit.id || null,
    wing,
    repo,
    branch,
    title: redactText(title),
    body: redactText(body),
    summary: redactText(summary),
    operations,
    filesChanged,
    diffPreview: redactText(diffChunks.join('\n\n')),
    status: 'plan-ready',
    isDemoPreview: false,
  };

  // Defense-in-depth: guarantee fix plans never contain raw secrets
  assertNoRawSecrets(JSON.stringify(plan));
  return plan;
}

/**
 * Execute a safe fix plan as a Draft PR on an allowlisted repository via Sprites 2 GitHub gateway.
 * Hard-throws if the repository is not allowlisted or if the branch name fails safety checks.
 */
export async function applySafeFixDraftPr(
  fixPlan,
  { repo, allowlist, defaultBranch = 'main', discover, request = fetch } = {},
) {
  const targetRepo = repo || fixPlan?.repo;
  if (!isRepoAuthorizedForPr(targetRepo, allowlist)) {
    throw new Error(
      `Repository "${String(targetRepo || '')}" is not authorized for autonomous Draft PRs. Add it via --allow-pr-repo.`,
    );
  }
  if (!fixPlan || !isSafePrBranch(fixPlan.branch)) {
    throw new Error(
      `Refusing unsafe PR branch "${String(fixPlan?.branch || '')}". Branch must match coal-commits/*.`,
    );
  }
  if (!Array.isArray(fixPlan.operations) || fixPlan.operations.length === 0) {
    throw new Error('Fix plan contains no file operations.');
  }

  assertNoRawSecrets(JSON.stringify(fixPlan));

  const prResult = await proposeDraftPrViaSprite(
    {
      repo: targetRepo,
      defaultBranch,
      branch: fixPlan.branch,
      title: fixPlan.title,
      body: fixPlan.body,
      operations: fixPlan.operations,
      summary: fixPlan.summary,
    },
    { discover, request },
  );

  return {
    ...prResult,
    exhibitId: fixPlan.exhibitId || null,
    diffPreview: fixPlan.diffPreview,
    isDemoPreview: false,
  };
}
