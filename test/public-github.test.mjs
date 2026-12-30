import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseGitHubInput, auditPublicGitHubTarget } from '../lib/public-github.mjs';
import { startMuseumServer } from '../lib/server.mjs';

const FAKE_STRIPE_KEY = ['sk', 'live', 'CoalCommitsFakeKey9876543210'].join('_');
const FAKE_AWS_KEY = ['AKIA', 'IOSFODNN7EXAMPL1'].join('');
const VAULT_COMMIT_SHA = '9f8e7d6c5b4a32109876543210fedcba98765432';
const PANIC_COMMIT_SHA = '1111111111111111111111111111111111111111';
const GHOST_COMMIT_SHA = '2222222222222222222222222222222222222222';
const MONOLITH_COMMIT_SHA = '3333333333333333333333333333333333333333';

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

function buildMockGitHubRequest() {
  const monolithFiles = Array.from({ length: 14 }, (_, idx) => ({
    filename: `src/module-${idx + 1}.js`,
    status: 'modified',
    additions: 35,
    deletions: 10,
    patch: `@@ -1,2 +1,4 @@\n+export const part${idx + 1} = ${idx + 1};\n`,
  }));

  const commitsList = [
    {
      sha: VAULT_COMMIT_SHA,
      commit: {
        message: 'chore: wire payment config',
        author: { name: 'Octo Dev', date: '2026-12-23T14:20:00-03:00' },
      },
      author: { login: 'octocat' },
      parents: [{ sha: PANIC_COMMIT_SHA }],
    },
    {
      sha: PANIC_COMMIT_SHA,
      commit: {
        message: 'hotfix: patch checkout crash before morning',
        author: { name: 'Octo Dev', date: '2026-12-24T03:14:00-03:00' },
      },
      author: { login: 'octocat' },
      parents: [{ sha: GHOST_COMMIT_SHA }],
    },
    {
      sha: GHOST_COMMIT_SHA,
      commit: {
        message: 'chore: keep safe copy of billing helper',
        author: { name: 'Octo Dev', date: '2026-12-24T11:30:00-03:00' },
      },
      author: { login: 'octocat' },
      parents: [{ sha: MONOLITH_COMMIT_SHA }],
    },
    {
      sha: MONOLITH_COMMIT_SHA,
      commit: {
        message: 'update',
        author: { name: 'Octo Dev', date: '2026-12-24T16:10:00-03:00' },
      },
      author: { login: 'octocat' },
      parents: [{ sha: '4444444444444444444444444444444444444444' }],
    },
  ];

  const commitDetails = {
    [VAULT_COMMIT_SHA]: {
      sha: VAULT_COMMIT_SHA,
      commit: commitsList[0].commit,
      author: commitsList[0].author,
      files: [
        {
          filename: '.env',
          status: 'added',
          additions: 2,
          deletions: 0,
          patch: `@@ -0,0 +1,2 @@\n+STRIPE_SECRET_KEY=${FAKE_STRIPE_KEY}\n+AWS_ACCESS_KEY_ID=${FAKE_AWS_KEY}\n`,
        },
      ],
    },
    [PANIC_COMMIT_SHA]: {
      sha: PANIC_COMMIT_SHA,
      commit: commitsList[1].commit,
      author: commitsList[1].author,
      files: [
        {
          filename: 'src/checkout.js',
          status: 'modified',
          additions: 18,
          deletions: 4,
          patch: '@@ -10,4 +10,18 @@\n+if (!cart) return null;\n',
        },
      ],
    },
    [GHOST_COMMIT_SHA]: {
      sha: GHOST_COMMIT_SHA,
      commit: commitsList[2].commit,
      author: commitsList[2].author,
      files: [
        {
          filename: 'src/billing_final_final_v2.js',
          status: 'added',
          additions: 42,
          deletions: 0,
          patch: '@@ -0,0 +1,2 @@\n+export const billing = true;\n',
        },
      ],
    },
    [MONOLITH_COMMIT_SHA]: {
      sha: MONOLITH_COMMIT_SHA,
      commit: commitsList[3].commit,
      author: commitsList[3].author,
      files: monolithFiles,
    },
  };

  return async function mockRequest(url) {
    const parsed = new URL(url);
    assert.equal(parsed.origin, 'https://api.github.com');

    if (parsed.pathname === '/repos/octocat/demo') {
      return jsonResponse({
        full_name: 'octocat/demo',
        default_branch: 'main',
        private: false,
        fork: false,
        archived: false,
      });
    }

    if (parsed.pathname === '/users/octocat/repos') {
      return jsonResponse([
        { full_name: 'octocat/forked-repo', default_branch: 'main', private: false, fork: true, archived: false },
        { full_name: 'octocat/archived-repo', default_branch: 'main', private: false, fork: false, archived: true },
        { full_name: 'octocat/demo', default_branch: 'main', private: false, fork: false, archived: false },
      ]);
    }

    if (parsed.pathname === '/repos/octocat/demo/commits') {
      return jsonResponse(commitsList);
    }

    if (parsed.pathname.startsWith('/repos/octocat/demo/commits/')) {
      const sha = parsed.pathname.split('/').pop();
      if (commitDetails[sha]) {
        return jsonResponse(commitDetails[sha]);
      }
      return jsonResponse({ message: 'Not Found' }, 404);
    }

    if (parsed.pathname === '/repos/ghost/missing-repo' || parsed.pathname === '/users/ghost-missing/repos') {
      return jsonResponse({ message: 'Not Found' }, 404);
    }

    if (parsed.pathname === '/repos/ratelimit/repo') {
      return jsonResponse({ message: 'API rate limit exceeded' }, 403);
    }

    return jsonResponse({ message: 'Not Found' }, 404);
  };
}

test('parseGitHubInput accepts valid users, slugs, and github.com URLs', () => {
  assert.deepEqual(parseGitHubInput('octocat'), { kind: 'user', owner: 'octocat' });
  assert.deepEqual(parseGitHubInput('@octocat'), { kind: 'user', owner: 'octocat' });
  assert.deepEqual(parseGitHubInput('  @octo-cat  '), { kind: 'user', owner: 'octo-cat' });
  assert.deepEqual(parseGitHubInput('octocat/repo'), {
    kind: 'repo',
    owner: 'octocat',
    repo: 'repo',
    fullName: 'octocat/repo',
  });
  assert.deepEqual(parseGitHubInput('https://github.com/octocat'), {
    kind: 'user',
    owner: 'octocat',
  });
  assert.deepEqual(parseGitHubInput('https://github.com/octocat/repo.git'), {
    kind: 'repo',
    owner: 'octocat',
    repo: 'repo',
    fullName: 'octocat/repo',
  });
  assert.deepEqual(parseGitHubInput('https://www.github.com/octocat/my.repo_1/'), {
    kind: 'repo',
    owner: 'octocat',
    repo: 'my.repo_1',
    fullName: 'octocat/my.repo_1',
  });
  assert.deepEqual(parseGitHubInput('github.com/octocat/repo'), {
    kind: 'repo',
    owner: 'octocat',
    repo: 'repo',
    fullName: 'octocat/repo',
  });
});

test('parseGitHubInput rejects non-github hosts, embedded credentials, traversal, and blanks', () => {
  const invalidInputs = [
    '',
    '   ',
    '@',
    null,
    undefined,
    'https://gitlab.com/octocat',
    'https://gitlab.com/octocat/repo',
    'https://evil.com/octocat',
    'https://github.com.evil.com/octocat',
    'http://127.0.0.1/octocat',
    'ftp://github.com/octocat',
    'javascript:alert(1)',
    'https://user:pass@github.com/octocat',
    'https://token@github.com/octocat/repo',
    'https://github.com:8443/octocat',
    '..',
    '../octocat',
    'octocat/..',
    'octocat/../secret',
    'octocat/repo/..',
    'https://github.com/octocat/../secret',
    'https://github.com/octocat/repo/..',
    'https://github.com/%2e%2e/secret',
    'octocat\\..\\secret',
    'octocat/repo/extra',
    '-badstart',
  ];

  for (const input of invalidInputs) {
    assert.throws(
      () => parseGitHubInput(input),
      (err) => err instanceof Error && err.statusCode === 400,
      `Expected 400 rejection for input: ${String(input)}`,
    );
  }
});

test('auditPublicGitHubTarget curates multiple wings with zero raw secrets and Zero-Link Vault sealing', async () => {
  const mockRequest = buildMockGitHubRequest();
  const report = await auditPublicGitHubTarget('octocat/demo', { request: mockRequest });

  assert.equal(report.source, 'public-github');
  assert.equal(report.owner, 'octocat');
  assert.equal(report.repos.length, 1);
  assert.equal(report.repos[0].repo, 'octocat/demo');
  assert.equal(report.repos[0].commitsInspected, 4);

  const wingsFound = new Set(report.exhibits.map((e) => e.wing));
  assert.ok(wingsFound.has('boveda-censurada'), 'Expected boveda-censurada exhibit');
  assert.ok(wingsFound.has('madrugada-panico'), 'Expected madrugada-panico exhibit');
  assert.ok(wingsFound.has('archivo-inmortal'), 'Expected archivo-inmortal exhibit');
  assert.ok(wingsFound.has('gran-commit-unico'), 'Expected gran-commit-unico exhibit');
  assert.ok(wingsFound.size >= 4);

  const serialized = JSON.stringify(report);

  // Zero raw secret characters anywhere in serialized output
  assert.equal(serialized.includes(FAKE_STRIPE_KEY), false);
  assert.equal(serialized.includes('CoalCommitsFakeKey9876543210'), false);
  assert.equal(serialized.includes(FAKE_AWS_KEY), false);

  // Zero-Link Vault sealing: real 40-char SHA and 7-char short SHA are completely absent
  assert.equal(serialized.includes(VAULT_COMMIT_SHA), false);
  assert.equal(serialized.includes(VAULT_COMMIT_SHA.slice(0, 7)), false);

  const vaultExhibits = report.exhibits.filter((e) => e.wing === 'boveda-censurada');
  assert.ok(vaultExhibits.length >= 1);
  for (const vex of vaultExhibits) {
    assert.equal(vex.evidence.commitUrl, null);
    assert.equal(vex.evidence.vaultSealed, true);
    assert.ok(vex.evidence.sha.startsWith('VAULT-SEAL-'), `Expected VAULT-SEAL-* sha, got ${vex.evidence.sha}`);
    assert.ok(vex.evidence.shortSha.startsWith('SEAL-'));
    assert.deepEqual(vex.evidence.relatedCommits, []);
  }

  // Non-vault exhibits keep verifiable commit URLs
  const panicExhibit = report.exhibits.find((e) => e.wing === 'madrugada-panico');
  assert.equal(
    panicExhibit.evidence.commitUrl,
    `https://github.com/octocat/demo/commit/${PANIC_COMMIT_SHA}`,
  );
});

test('auditPublicGitHubTarget seals Vault SHA even when the same commit triggers another wing', async () => {
  const sameCommitSha = 'abcdef0123456789abcdef0123456789abcdef01';
  const request = async (url) => {
    const { pathname } = new URL(url);
    if (pathname === '/repos/octocat/night-leak') {
      return jsonResponse({ full_name: 'octocat/night-leak', default_branch: 'main', private: false });
    }
    if (pathname === '/repos/octocat/night-leak/commits') {
      return jsonResponse([
        {
          sha: sameCommitSha,
          commit: {
            message: 'hotfix at 3am',
            author: { name: 'Octo', date: '2026-12-24T03:22:00-03:00' },
          },
          author: { login: 'octocat' },
          parents: [{ sha: '0000000000000000000000000000000000000001' }],
        },
      ]);
    }
    if (pathname === `/repos/octocat/night-leak/commits/${sameCommitSha}`) {
      return jsonResponse({
        sha: sameCommitSha,
        commit: {
          message: 'hotfix at 3am',
          author: { name: 'Octo', date: '2026-12-24T03:22:00-03:00' },
        },
        author: { login: 'octocat' },
        files: [
          {
            filename: 'src/config.js',
            status: 'modified',
            additions: 1,
            deletions: 0,
            patch: `@@ -0,0 +1,1 @@\n+const stripeKey = "${FAKE_STRIPE_KEY}";\n`,
          },
        ],
      });
    }
    return jsonResponse({ message: 'Not Found' }, 404);
  };

  const report = await auditPublicGitHubTarget('octocat/night-leak', { request });
  const serialized = JSON.stringify(report);
  assert.equal(serialized.includes(FAKE_STRIPE_KEY), false);
  assert.equal(serialized.includes(sameCommitSha), false);
  assert.equal(serialized.includes(sameCommitSha.slice(0, 7)), false);
  for (const ex of report.exhibits) {
    assert.equal(ex.evidence.commitUrl, null);
    assert.ok(ex.evidence.sha.startsWith('VAULT-SEAL-'));
  }
});

test('auditPublicGitHubTarget supports @username lookup and maps 404 and 429 cleanly', async () => {
  const mockRequest = buildMockGitHubRequest();

  const userReport = await auditPublicGitHubTarget('@octocat', { request: mockRequest });
  assert.equal(userReport.owner, 'octocat');
  assert.equal(userReport.repos.length, 1);
  assert.equal(userReport.repos[0].repo, 'octocat/demo');

  await assert.rejects(
    () => auditPublicGitHubTarget('ghost/missing-repo', { request: mockRequest }),
    (err) => err.statusCode === 404,
  );

  await assert.rejects(
    () => auditPublicGitHubTarget('ratelimit/repo', { request: mockRequest }),
    (err) => err.statusCode === 429,
  );
});

test('live HTTP server exposes /api/try-github, enforces CSP, blocks vault-private.json & state/, and serves /web/sweater.js', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'museo-public-github-server-'));
  let serverHandle;
  try {
    mkdirSync(join(scratch, 'web'), { recursive: true });
    mkdirSync(join(scratch, 'state'), { recursive: true });
    mkdirSync(join(scratch, 'archive'), { recursive: true });

    // Place private vault manifests and sweater.js fixture in scratch workspace
    writeFileSync(join(scratch, 'vault-private.json'), '{"sealed":true}\n', 'utf8');
    writeFileSync(join(scratch, 'state', 'vault-private.json'), '{"sealed":true}\n', 'utf8');
    writeFileSync(join(scratch, 'archive', 'vault-private.json'), '{"sealed":true}\n', 'utf8');
    writeFileSync(
      join(scratch, 'web', 'sweater.js'),
      'window.MuseoSweater = window.MuseoSweater || {};\n',
      'utf8',
    );

    serverHandle = await startMuseumServer({
      dir: scratch,
      host: '127.0.0.1',
      port: 0,
      pineconeTransport: { disabled: true },
      publicGitHubTransport: { request: buildMockGitHubRequest() },
    });

    const base = serverHandle.url;

    // 1. GET /api/try-github?input=octocat/demo -> 200 MuseumReport + strict CSP
    const okRes = await fetch(`${base}/api/try-github?input=octocat%2Fdemo`);
    assert.equal(okRes.status, 200);
    const csp = okRes.headers.get('content-security-policy') || '';
    assert.ok(csp.includes("connect-src 'self' https://api.github.com"), `Unexpected CSP: ${csp}`);
    assert.ok(csp.includes("default-src 'self'"));
    assert.ok(csp.includes("script-src 'self'"));
    assert.ok(csp.includes("object-src 'none'"));
    assert.ok(csp.includes("base-uri 'none'"));
    assert.ok(csp.includes("frame-ancestors 'none'"));

    const report = await okRes.json();
    assert.equal(report.source, 'public-github');
    assert.equal(report.owner, 'octocat');
    const serialized = JSON.stringify(report);
    assert.equal(serialized.includes(FAKE_STRIPE_KEY), false);
    assert.equal(serialized.includes(VAULT_COMMIT_SHA), false);
    const vaultEx = report.exhibits.find((e) => e.wing === 'boveda-censurada');
    assert.ok(vaultEx);
    assert.equal(vaultEx.evidence.commitUrl, null);
    assert.ok(vaultEx.evidence.sha.startsWith('VAULT-SEAL-'));

    // 2. Invalid input & missing input -> 400 JSON
    const missingRes = await fetch(`${base}/api/try-github`);
    assert.equal(missingRes.status, 400);
    assert.ok((await missingRes.json()).error);

    const badHostRes = await fetch(`${base}/api/try-github?input=${encodeURIComponent('https://evil.com/octocat')}`);
    assert.equal(badHostRes.status, 400);
    assert.ok((await badHostRes.json()).error);

    const travInputRes = await fetch(`${base}/api/try-github?input=${encodeURIComponent('octocat/../secret')}`);
    assert.equal(travInputRes.status, 400);

    // 3. Unknown repo -> 404 JSON
    const notFoundRes = await fetch(`${base}/api/try-github?input=ghost%2Fmissing-repo`);
    assert.equal(notFoundRes.status, 404);
    assert.ok((await notFoundRes.json()).error);

    // 4. Rate-limited repo -> 429 JSON
    const rateLimitRes = await fetch(`${base}/api/try-github?input=ratelimit%2Frepo`);
    assert.equal(rateLimitRes.status, 429);
    assert.ok((await rateLimitRes.json()).error);

    // 5. Private vault manifests and state/ can NEVER be served -> 404
    const rootVaultRes = await fetch(`${base}/vault-private.json`);
    assert.equal(rootVaultRes.status, 404);

    const stateVaultRes = await fetch(`${base}/state/vault-private.json`);
    assert.equal(stateVaultRes.status, 404);

    const archiveVaultRes = await fetch(`${base}/archive/vault-private.json`);
    assert.equal(archiveVaultRes.status, 404);

    // 6. /web/sweater.js serves cleanly with 200 and JavaScript MIME type
    const sweaterRes = await fetch(`${base}/web/sweater.js`);
    assert.equal(sweaterRes.status, 200);
    assert.equal(sweaterRes.headers.get('content-type'), 'application/javascript; charset=utf-8');
    assert.ok((await sweaterRes.text()).includes('MuseoSweater'));
  } finally {
    if (serverHandle?.server) {
      await new Promise((r) => serverHandle.server.close(r));
    }
    rmSync(scratch, { recursive: true, force: true });
  }
});
