/**
 * Actionable engineering lessons engine for «Coal & Commits».
 * Pairs curatorial humor with concrete remediation targets, copyable commands,
 * verification checklists, and preventive guardrails.
 */

import { redactText } from './redact.mjs';

function safeShellArg(value) {
  const clean = redactText(String(value || '')).replace(/[\r\n\0]/g, '').trim();
  if (!clean) return "''";
  if (/^[A-Za-z0-9._/@:-]+$/.test(clean)) return clean;
  return `'${clean.replace(/'/g, "'\\''")}'`;
}

function pickTargets(evidence, fallback) {
  const files = Array.isArray(evidence?.files)
    ? evidence.files
        .map((f) => redactText(String(f || '').trim()))
        .filter(Boolean)
        .slice(0, 6)
    : [];
  return files.length > 0 ? files : fallback;
}

function shortShaOf(evidence) {
  const raw = String(evidence?.shortSha || evidence?.sha || 'HEAD').slice(0, 7);
  return /^[a-f0-9]{4,40}$/i.test(raw) ? raw : 'HEAD';
}

function buildChecklist(prefix, items) {
  return items.map((text, idx) => ({
    id: `${prefix}-${idx + 1}`,
    text: redactText(text),
  }));
}

const PENDULUM_LABELS = Object.freeze({
  'revert-de-revert': 'revert-of-revert',
  'archivo-resucitado': 'deleted-and-resurrected file',
  'borrado-y-reagregado-masivo': 'mass delete-and-restore',
});

/**
 * Build a concrete, wing-specific engineering lesson grounded in real commit evidence.
 * @param {string} wingId
 * @param {object} evidence
 * @param {object} [metrics]
 */
export function buildLesson(wingId, evidence = {}, metrics = {}) {
  const sha = shortShaOf(evidence);
  const repo = redactText(String(evidence?.repo || 'the repository'));
  const targets = pickTargets(evidence, [`commit ${sha} in ${repo}`]);
  const primaryFile = targets[0];

  switch (wingId) {
    case 'gran-commit-unico': {
      const filesCount = Number(metrics?.filesChanged) || targets.length;
      const totalLines = Number(metrics?.totalLines) || 0;
      return {
        title: 'Atomic commits and intentional messages (Conventional Commits)',
        summary: redactText(
          `Commit ${sha} packed ${filesCount} file(s) and ${totalLines} lines behind a cryptic subject. Split independent changes with interactive staging and document the why before pushing.`,
        ),
        whyItMatters:
          'Monolithic commits without context break git bisect, stall code reviews, and turn a simple revert into high-risk surgery.',
        targets,
        commands: [
          `git show --stat ${sha}`,
          'git add -p',
          `git log -n 5 --oneline -- ${safeShellArg(primaryFile)}`,
        ],
        checklist: buildChecklist('gcu', [
          `Audit the blast radius of ${sha} and separate refactors, styling, and business logic in future PRs.`,
          'Use `git add -p` to stage only hunks belonging to a single logical intent.',
          'Adopt `type(scope): imperative summary` with the rationale documented in the commit body.',
          'Set a soft PR size guardrail (~300–400 changed lines) with automated CI nudges.',
        ]),
        guardrail:
          'Add a `commit-msg` hook (or CI check) rejecting generic messages (`wip`, `update`, `changes`, `fix`) and flagging PRs above 400 modified lines.',
      };
    }

    case 'fix-eterno': {
      const streak = Number(metrics?.streakLength) || Math.max(3, evidence?.relatedCommits?.length || 3);
      const elapsed = Number(metrics?.elapsedMinutes) || 0;
      return {
        title: 'Validate locally and squash retry chains before pushing',
        summary: redactText(
          `${repo} recorded ${streak} consecutive fix commits${elapsed > 0 ? ` in ${elapsed} minutes` : ''}. Verify fixes locally with fast targeted tests and autosquash noise before sharing your branch.`,
        ),
        whyItMatters:
          'Using the remote repository or CI as a compiler pollutes git log, burns pipeline minutes, and obscures the true root cause of a defect.',
        targets,
        commands: [
          `git log -n ${streak} --oneline ${sha}`,
          `git rebase -i --autosquash ${sha}~${streak}`,
          `git commit --fixup=${sha}`,
        ],
        checklist: buildChecklist('fix', [
          'Reproduce the bug locally and write a focused regression test before editing the fix.',
          'Run your linter and targeted tests locally before every `git push`.',
          'Fold trial commits (`fix2`, `typo`, `pls work`) with `git rebase -i` or Squash & Merge on the PR.',
          `Review ${primaryFile} for accumulated band-aid patches and leftover debug code.`,
        ]),
        guardrail:
          'Wire a `pre-push` hook running fast unit tests and enable Squash & Merge on pull requests to keep the main branch readable.',
      };
    }

    case 'archivo-inmortal': {
      const clusterSize = Number(metrics?.siblingClusterSize) || targets.length;
      const rmTargets = targets.slice(0, 3).map(safeShellArg).join(' ');
      return {
        title: 'Trust Git history and retire ghost backup files',
        summary: redactText(
          `Detected ${clusterSize} sibling variants or ghost copies (${targets.slice(0, 2).join(', ')}). Consolidate onto one source of truth and let Git archive previous revisions.`,
        ),
        whyItMatters:
          'Keeping `_old`, `_backup`, or `_final_final_v2` copies invites edits to the wrong file, phantom bugs in production, and extra cognitive load for teammates.',
        targets,
        commands: [
          `git log --stat -- ${safeShellArg(primaryFile)}`,
          `git rm ${rmTargets}`,
          'git tag archive/backup-before-cleanup && git status',
        ],
        checklist: buildChecklist('arc', [
          `Run \`git diff --no-index\` between the live file and ${primaryFile} to confirm no unique logic is lost.`,
          'Create a lightweight Git tag if you want a quick bookmark instead of duplicating files in the tree.',
          'Remove obsolete `_final`, `_old`, `_bak`, `_copy`, and `_v2` duplicates with `git rm`.',
          'Update `.gitignore` so `.bak`, `.orig`, and `.tmp` files never enter the index again.',
        ]),
        guardrail:
          'Add a CI filename lint rule and `.gitignore` entries blocking `*final_final*`, `*_old*`, `*_backup*`, `*_copy*`, `*.bak`, and `*.orig`.',
      };
    }

    case 'madrugada-panico': {
      const localTime = redactText(String(evidence?.localTime || metrics?.localTime || 'the small hours'));
      return {
        title: 'Freeze 3 AM heroics: runbooks, feature flags, and daylight review',
        summary: redactText(
          `Commit ${sha} was authored at ${localTime} local time in ${repo}. During late-night incidents, prefer reversible mitigation (rollback or feature flag) and leave refactors for daylight.`,
        ),
        whyItMatters:
          'Fatigue between 01:00 and 05:30 sharply increases omission bugs, untested deploys, and secondary regressions that compound an active outage.',
        targets,
        commands: [
          `git show ${sha}`,
          `git revert --no-edit ${sha}`,
          `git log --since="1 day ago" --stat -- ${safeShellArg(primaryFile)}`,
        ],
        checklist: buildChecklist('mad', [
          `Perform a fresh daylight code review over the complete diff of ${sha}.`,
          'Add an automated regression test covering the exact failure mode that triggered the late-night fix.',
          'Capture the incident trigger and one-step rollback procedure in a repeatable runbook.',
          'Gate risky production changes behind feature flags or instant-rollback canary deploys.',
        ]),
        guardrail:
          'Require peer review and green CI checks on `main`, paired with one-click rollbacks so incidents never demand live 3 AM surgery.',
      };
    }

    case 'borrar-y-pegar': {
      const patternLabel = PENDULUM_LABELS[metrics?.pattern] || 'history pendulum';
      return {
        title: 'Use short-lived branches, feature flags, and smoke tests before chain-reverting',
        summary: redactText(
          `Detected a "${patternLabel}" cycle around ${sha} in ${repo}. Isolate risky experiments on short-lived branches and validate with smoke tests before deleting or restoring large blocks.`,
        ),
        whyItMatters:
          'Reverts of reverts and resurrected files scramble git blame provenance, reintroduce fixed bugs, and trigger painful merge conflicts across parallel work.',
        targets,
        commands: [
          `git log --oneline --graph -n 10 -- ${safeShellArg(primaryFile)}`,
          `git diff ${sha}~1 ${sha} --stat`,
          'git switch -c feat/isolated-experiment',
        ],
        checklist: buildChecklist('byp', [
          `Inspect the commit graph of ${primaryFile} to verify no intermediate fix was dropped during the pendulum swing.`,
          'Add a smoke or contract test that guards critical paths before merging large deletions.',
          'Use feature flags or preview environments instead of reverting and re-applying commits on `main`.',
          'Document in every revert message what broke and what verification is required before re-landing.',
        ]),
        guardrail:
          'Enable preview environments and automated integration smoke tests on every PR so breakages surface before hitting `main`.',
      };
    }

    case 'boveda-censurada': {
      const count = Number(metrics?.secretFindingsCount) || 1;
      const sensitiveList = targets.slice(0, 3);
      const filterArgs = sensitiveList.map((f) => `--path ${safeShellArg(f)}`).join(' ');
      return {
        title: 'Rotate first, scrub Git history, and block leaks at pre-commit',
        summary: redactText(
          `The Redacted Vault caught ${count} credential or sensitive-file finding(s) in ${sha} (redacted at ingestion). Any secret that touched Git must be treated as compromised even if deleted later.`,
        ),
        whyItMatters:
          'Automated scanners scrape public repositories within seconds of a push; leaking credentials or `.env` files exposes cloud accounts, databases, and billing.',
        targets,
        commands: [
          'gitleaks detect --source . --redact',
          `git filter-repo --invert-paths ${filterArgs || '--path .env'}`,
          'git check-ignore -v .env .env.local',
        ],
        checklist: buildChecklist('bov', [
          'ROTATE FIRST: immediately revoke and regenerate every exposed key, token, or password with its provider.',
          `Purge sensitive files (${sensitiveList.join(', ')}) from the entire Git history using \`git filter-repo\` or BFG Repo-Cleaner.`,
          'Move live values into a secret manager (Sprites connectors, Fly Secrets, Vault) and commit only `.env.example` placeholders.',
          'Add `.env*` (except `.env.example`), `*.pem`, `*.key`, and `credentials.json` to `.gitignore`.',
          'Audit provider access logs for unauthorized activity dating back to the commit timestamp.',
        ]),
        guardrail:
          'Install `gitleaks` in pre-commit and enable GitHub Secret Scanning with Push Protection so credentials are blocked before leaving your machine.',
      };
    }

    default:
      return {
        title: 'Continuous Git history hygiene',
        summary: redactText(
          `Review commit ${sha} in ${repo} and reinforce atomic commits, local verification, and automated branch guardrails.`,
        ),
        whyItMatters:
          'A clean Git history is the highest-leverage living documentation during incidents, security audits, and teammate onboarding.',
        targets,
        commands: [`git show --stat ${sha}`, 'git log -n 5 --oneline'],
        checklist: buildChecklist('gen', [
          `Audit the files modified in ${sha}.`,
          'Add automated tests to lock in expected behavior and prevent regressions.',
          'Enable pre-push validation hooks and CI checks.',
        ]),
        guardrail: 'Keep automated CI checks and peer review enforced on every change.',
      };
  }
}
