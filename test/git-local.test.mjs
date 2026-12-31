import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { inspectLocalRepo } from '../lib/git-local.mjs';
import { detectExhibitsForRepo } from '../lib/detectors.mjs';
import { assertNoRawSecrets } from '../lib/redact.mjs';
import { parseLocalClock } from '../lib/schema.mjs';

function git(dir, args, env = {}) {
  return execFileSync('git', ['-C', dir, ...args], {
    encoding: 'utf8',
    timeout: 10_000,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'test-dev',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'test-dev',
      GIT_COMMITTER_EMAIL: 'test@example.com',
      ...env,
    },
  });
}

function writeFile(root, rel, content) {
  const full = join(root, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content, 'utf8');
}

function commit(root, isoDate, msg) {
  git(root, ['add', '-A']);
  git(root, ['commit', '-m', msg], {
    GIT_AUTHOR_DATE: isoDate,
    GIT_COMMITTER_DATE: isoDate,
  });
}

test('inspectLocalRepo extracts real Git history read-only, preserves author timezone, and feeds all 6 wings', () => {
  const root = mkdtempSync(join(tmpdir(), 'museo-git-local-'));
  const fakeGhToken = ['ghp_', 'TestRepoFakeSecret9988776655443322'].join('');
  try {
    git(root, ['init', '-b', 'main']);

    // Commit 1: baseline
    writeFile(root, 'README.md', '# Test Repo\n');
    writeFile(root, 'app.js', 'export const v = 1;\n');
    commit(root, '2026-10-01T14:00:00-03:00', 'feat: initial scaffold');

    // Commit 2: Gran commit único (9 files, "wip")
    for (let i = 1; i <= 9; i += 1) {
      writeFile(root, `src/mod${i}.js`, Array.from({ length: 45 }, (_, j) => `export const x${j} = ${j};`).join('\n') + '\n');
    }
    commit(root, '2026-10-02T16:00:00-03:00', 'wip');

    // Commits 3-5: Fix eterno
    writeFile(root, 'app.js', 'export const v = 2;\n');
    commit(root, '2026-10-03T11:00:00-03:00', 'fix');
    writeFile(root, 'app.js', 'export const v = 3;\n');
    commit(root, '2026-10-03T11:05:00-03:00', 'fix2');
    writeFile(root, 'app.js', 'export const v = 4;\n');
    commit(root, '2026-10-03T11:10:00-03:00', 'otra vez');

    // Commit 6: Archivo inmortal + Madrugada de pánico (03:17 -03:00)
    writeFile(root, 'docs/plan_final_final_v2.md', '# final\n');
    commit(root, '2026-10-04T03:17:00-03:00', 'urgente prod ayuda');

    // Commits 7-8: Borrar y pegar
    unlinkSync(join(root, 'app.js'));
    commit(root, '2026-10-05T15:00:00-03:00', 'chore: remove app');
    writeFile(root, 'app.js', 'export const v = 4;\n');
    commit(root, '2026-10-05T15:20:00-03:00', 'chore: restore app');

    // Commit 9: Bóveda censurada (secret in patch)
    writeFile(root, 'config.js', `export const GH = "${fakeGhToken}";\n`);
    commit(root, '2026-10-06T12:00:00-03:00', 'chore: add token config');

    // Add an uncommitted file to verify inspectLocalRepo ignores working tree and stays read-only
    writeFile(root, 'untracked-scratch.txt', 'must never be committed or touched\n');
    const statusBefore = git(root, ['status', '--porcelain']);

    const record = inspectLocalRepo(root, { repoSlug: 'northpole-dev/real-local-test', maxCommits: 30 });
    const statusAfter = git(root, ['status', '--porcelain']);

    assert.equal(statusAfter, statusBefore, 'working tree must remain completely untouched');
    assert.equal(record.repo, 'northpole-dev/real-local-test');
    assert.equal(record.commitsInspected, 9);

    // Verify author timezone offset was preserved verbatim
    const madrugadaCommit = record.commits.find((c) => c.subject === 'urgente prod ayuda');
    assert.ok(madrugadaCommit, 'madrugada commit should exist');
    const clock = parseLocalClock(madrugadaCommit.date);
    assert.equal(clock.hour, 3);
    assert.equal(clock.minute, 17);
    assert.equal(clock.offset, '-03:00');

    // Run full detectors over real Git commits
    const exhibits = detectExhibitsForRepo(record);
    const wingsFound = new Set(exhibits.map((e) => e.wing));
    for (const expectedWing of [
      'gran-commit-unico',
      'fix-eterno',
      'archivo-inmortal',
      'madrugada-panico',
      'borrar-y-pegar',
      'boveda-censurada',
    ]) {
      assert.ok(wingsFound.has(expectedWing), `expected wing ${expectedWing} to be detected from real git repo`);
    }

    // Strict zero-leak check on all produced exhibits
    assertNoRawSecrets(JSON.stringify(exhibits), [fakeGhToken]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('inspectLocalRepo fails cleanly for non-git directories', () => {
  const root = mkdtempSync(join(tmpdir(), 'museo-not-git-'));
  try {
    assert.throws(() => inspectLocalRepo(root), /not a valid Git repository/i);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
