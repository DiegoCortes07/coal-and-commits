import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ALLOWED_BRANCH_PREFIX,
  isSafePrBranch,
  isRepoAuthorizedForPr,
  planSafeFixForExhibit,
  applySafeFixDraftPr,
} from '../lib/fixer.mjs';
import { proposeDraftPrViaSprite } from '../lib/connectors/github.mjs';
import { parseCliArgs, HELP_TEXT } from '../curator.mjs';
import { assertNoRawSecrets } from '../lib/redact.mjs';

function jsonResponse(payload, { status = 200 } = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('isSafePrBranch enforces coal-commits/ prefix and rejects main, master, HEAD, traversal, and double slashes', () => {
  assert.equal(ALLOWED_BRANCH_PREFIX, 'coal-commits/');

  // Valid safe branches
  const valid = [
    'coal-commits/night-fix-ghost-files',
    'coal-commits/vault-guard-7a2f9c1b',
    'coal-commits/fix_1.0-clean',
    'coal-commits/abc',
  ];
  for (const branch of valid) {
    assert.equal(isSafePrBranch(branch), true, `Expected ${branch} to be accepted`);
  }

  // Dangerous / invalid branches MUST be rejected
  const invalid = [
    '',
    null,
    undefined,
    'main',
    'master',
    'HEAD',
    'head',
    'feature/something',
    'coal-commits/',
    'coal-commits/ab',
    'coal-commits/Main',
    'coal-commits/..',
    'coal-commits/a..b',
    'coal-commits//double-slash',
    'coal-commits/with spaces',
    'coal-commits/-leading-dash',
    'coal-commits/.leading-dot',
    'coal-commits/' + 'a'.repeat(70),
  ];
  for (const branch of invalid) {
    assert.equal(isSafePrBranch(branch), false, `Expected ${String(branch)} to be rejected`);
  }
});

test('isRepoAuthorizedForPr denies empty allowlists and unauthorized repos, matches exact owner/repo case-insensitively', () => {
  assert.equal(isRepoAuthorizedForPr('northpole-dev/holiday-landing', []), false);
  assert.equal(isRepoAuthorizedForPr('northpole-dev/holiday-landing', null), false);
  assert.equal(isRepoAuthorizedForPr('northpole-dev/holiday-landing', undefined), false);
  assert.equal(isRepoAuthorizedForPr('northpole-dev/other-repo', ['northpole-dev/holiday-landing']), false);
  assert.equal(isRepoAuthorizedForPr('northpole-dev/holiday-landing-extra', ['northpole-dev/holiday-landing']), false);
  assert.equal(isRepoAuthorizedForPr('not-a-repo', ['not-a-repo']), false);

  assert.equal(isRepoAuthorizedForPr('northpole-dev/holiday-landing', ['northpole-dev/holiday-landing']), true);
  assert.equal(isRepoAuthorizedForPr('Northpole-Dev/Holiday-Landing', ['northpole-dev/holiday-landing']), true);
});

test('planSafeFixForExhibit generates concrete, secret-free unified diffs for ghost files, Vault, and guardrails', () => {
  // 1. archivo-inmortal: deletes unreferenced ghost files + adds .gitignore rules
  const ghostExhibit = {
    id: 'archivo-inmortal--northpole-dev-holiday-landing--abc1234-hero-old-css',
    wing: 'archivo-inmortal',
    title: 'Ghost copy "hero_old.css"',
    evidence: {
      repo: 'northpole-dev/holiday-landing',
      sha: 'abc1234567890abcdef1234567890abcdef12345',
      shortSha: 'abc1234',
      files: ['styles/hero_old.css', 'styles/hero_final_v2.css'],
    },
  };

  const ghostPlan = planSafeFixForExhibit(ghostExhibit, { referencedPaths: [] });
  assert.equal(isSafePrBranch(ghostPlan.branch), true);
  assert.ok(ghostPlan.operations.some((op) => op.type === 'delete-file' && op.path === 'styles/hero_old.css'));
  assert.ok(ghostPlan.operations.some((op) => op.type === 'delete-file' && op.path === 'styles/hero_final_v2.css'));
  assert.ok(ghostPlan.operations.some((op) => op.type === 'upsert-file' && op.path === '.gitignore'));
  assert.ok(ghostPlan.diffPreview.includes('--- a/styles/hero_old.css'));
  assert.ok(ghostPlan.diffPreview.includes('+++ /dev/null'));
  assert.ok(ghostPlan.diffPreview.includes('*_old.*'));
  assert.ok(ghostPlan.diffPreview.includes('*_final_v2.*'));
  assert.ok(ghostPlan.diffPreview.includes('*_backup.*'));
  assert.ok(ghostPlan.diffPreview.includes('*.bak'));

  // When a ghost file IS referenced, it MUST NOT be deleted
  const cautiousPlan = planSafeFixForExhibit(ghostExhibit, {
    referencedPaths: ['styles/hero_old.css', 'styles/hero_final_v2.css'],
  });
  assert.equal(
    cautiousPlan.operations.some((op) => op.type === 'delete-file'),
    false,
    'Referenced ghost files must not be deleted',
  );
  assert.ok(cautiousPlan.operations.some((op) => op.type === 'upsert-file' && op.path === '.gitignore'));

  // 2. boveda-censurada: NEVER touches history or quotes secrets; adds .gitignore + secret-guard.yml
  const fakeAws = ['AKIA', 'IOSFODNN7EXAMPLE'].join('');
  const vaultExhibit = {
    id: 'boveda-censurada--northpole-dev-checkout--vault-s-7a2f9c1b',
    wing: 'boveda-censurada',
    title: 'Vault sealed: .env.production',
    evidence: {
      repo: 'northpole-dev/checkout',
      sha: 'VAULT-SEAL-7A2F9C1B',
      shortSha: 'SEAL-7A2F',
      commitUrl: null,
      vaultSealed: true,
      files: ['.env.production'],
      excerpt: `[.env.production:2] AWS_ACCESS_KEY_ID=[REDACTED · aws-access-key · 20 chars]`,
    },
  };

  const vaultPlan = planSafeFixForExhibit(vaultExhibit);
  assert.equal(isSafePrBranch(vaultPlan.branch), true);
  assert.ok(vaultPlan.operations.some((op) => op.type === 'upsert-file' && op.path === '.gitignore'));
  assert.ok(
    vaultPlan.operations.some(
      (op) => op.type === 'upsert-file' && op.path === '.github/workflows/secret-guard.yml',
    ),
  );
  const gitignoreOp = vaultPlan.operations.find((op) => op.path === '.gitignore');
  assert.ok(gitignoreOp.content.includes('.env'));
  assert.ok(gitignoreOp.content.includes('!.env.example'));
  assert.ok(gitignoreOp.content.includes('*.pem'));
  assert.ok(gitignoreOp.content.includes('*.key'));
  assert.ok(gitignoreOp.content.includes('credentials.json'));
  assertNoRawSecrets(JSON.stringify(vaultPlan), [fakeAws]);

  // 3. Other wings -> tailored .github/pull_request_template.md
  for (const wing of ['fix-eterno', 'gran-commit-unico', 'madrugada-panico', 'borrar-y-pegar']) {
    const plan = planSafeFixForExhibit({
      id: `${wing}--acme-app--1234567`,
      wing,
      title: `Exhibit ${wing}`,
      evidence: { repo: 'acme/app', sha: '1'.repeat(40), shortSha: '1111111', files: ['src/app.mjs'] },
    });
    assert.equal(isSafePrBranch(plan.branch), true);
    assert.ok(
      plan.operations.some(
        (op) => op.type === 'upsert-file' && op.path === '.github/pull_request_template.md',
      ),
    );
    assert.ok(plan.diffPreview.includes('+++ b/.github/pull_request_template.md'));
    assertNoRawSecrets(JSON.stringify(plan));
  }
});

test('proposeDraftPrViaSprite and applySafeFixDraftPr enforce draft:true, coal-commits/ refs, allowlist, and hard refusal on main', async () => {
  const discover = () => ({
    match: 'connected',
    connector: {
      gateway_base_url: 'http://sprite.internal/v1/gateway/github/conn_pr1',
      account: 'northpole-dev',
    },
  });

  // Hard refusal on main / master / non-prefixed branch
  for (const badBranch of ['main', 'master', 'HEAD', 'feat/not-allowed']) {
    await assert.rejects(
      () =>
        proposeDraftPrViaSprite(
          {
            repo: 'northpole-dev/holiday-landing',
            branch: badBranch,
            title: 'Should fail',
            body: 'Unsafe branch',
            operations: [{ type: 'upsert-file', path: '.gitignore', content: '*.bak\n' }],
          },
          { discover, request: async () => jsonResponse({}) },
        ),
      /coal-commits\/|unsafe|branch/i,
    );
  }

  // applySafeFixDraftPr refuses unauthorized repo
  const fixPlan = planSafeFixForExhibit({
    id: 'archivo-inmortal--northpole-dev-holiday-landing--abc1234',
    wing: 'archivo-inmortal',
    title: 'Ghost copy "hero_old.css"',
    evidence: {
      repo: 'northpole-dev/holiday-landing',
      sha: 'a'.repeat(40),
      shortSha: 'aaaaaaa',
      files: ['styles/hero_old.css'],
    },
  });

  await assert.rejects(
    () =>
      applySafeFixDraftPr(fixPlan, {
        repo: 'northpole-dev/holiday-landing',
        allowlist: [],
        discover,
        request: async () => jsonResponse({}),
      }),
    /authorized|allowlist/i,
  );

  // Mock full Sprites 2 gateway Draft PR flow
  const calls = [];
  const baseSha = '9'.repeat(40);
  const request = async (url, init = {}) => {
    const href = String(url);
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ method: init.method, href, body });
    assert.ok(href.startsWith('http://sprite.internal/v1/gateway/github/conn_pr1/'));
    for (const k of Object.keys(init.headers || {})) {
      assert.notEqual(k.toLowerCase(), 'authorization');
    }

    if (init.method === 'GET' && href.endsWith('/git/ref/heads/main')) {
      return jsonResponse({ object: { sha: baseSha } });
    }
    if (init.method === 'POST' && href.endsWith('/git/refs')) {
      return jsonResponse({ ref: body.ref, object: { sha: body.sha } }, { status: 201 });
    }
    if (init.method === 'GET' && href.includes('/contents/styles/hero_old.css')) {
      return jsonResponse({ sha: 'file-sha-ghost-1' });
    }
    if (init.method === 'DELETE' && href.includes('/contents/styles/hero_old.css')) {
      return jsonResponse({ commit: { sha: 'commit-del-1' } });
    }
    if (init.method === 'GET' && href.includes('/contents/.gitignore')) {
      return new Response('Not Found', { status: 404 });
    }
    if (init.method === 'PUT' && href.includes('/contents/.gitignore')) {
      return jsonResponse({ content: { path: '.gitignore' } }, { status: 201 });
    }
    if (init.method === 'POST' && href.endsWith('/pulls')) {
      return jsonResponse(
        {
          number: 42,
          html_url: 'https://github.com/northpole-dev/holiday-landing/pull/42',
          title: body.title,
          draft: body.draft,
          created_at: '2026-12-30T03:30:00Z',
        },
        { status: 201 },
      );
    }
    throw new Error(`Unexpected gateway call: ${init.method} ${href}`);
  };

  const result = await applySafeFixDraftPr(fixPlan, {
    repo: 'northpole-dev/holiday-landing',
    allowlist: ['northpole-dev/holiday-landing'],
    defaultBranch: 'main',
    discover,
    request,
  });

  assert.equal(result.status, 'draft-pr-open');
  assert.equal(result.prNumber, 42);
  assert.equal(result.prUrl, 'https://github.com/northpole-dev/holiday-landing/pull/42');
  assert.equal(result.branch, fixPlan.branch);
  assert.equal(result.isDemoPreview, false);

  const createRefCall = calls.find((c) => c.method === 'POST' && c.href.endsWith('/git/refs'));
  assert.ok(createRefCall, 'Expected POST /git/refs call');
  assert.equal(createRefCall.body.ref, `refs/heads/${fixPlan.branch}`);
  assert.equal(createRefCall.body.sha, baseSha);

  const deleteCall = calls.find((c) => c.method === 'DELETE' && c.href.includes('/contents/styles/hero_old.css'));
  assert.ok(deleteCall, 'Expected DELETE /contents/styles/hero_old.css');
  assert.equal(deleteCall.body.sha, 'file-sha-ghost-1');
  assert.equal(deleteCall.body.branch, fixPlan.branch);

  const putCall = calls.find((c) => c.method === 'PUT' && c.href.includes('/contents/.gitignore'));
  assert.ok(putCall, 'Expected PUT /contents/.gitignore');
  assert.equal(putCall.body.branch, fixPlan.branch);

  const pullCall = calls.find((c) => c.method === 'POST' && c.href.endsWith('/pulls'));
  assert.ok(pullCall, 'Expected POST /pulls');
  assert.equal(pullCall.body.draft, true, 'PR MUST ALWAYS be draft: true');
  assert.equal(pullCall.body.head, fixPlan.branch);
  assert.equal(pullCall.body.base, 'main');
});

test('curator CLI parses repeatable and comma-separated --allow-pr-repo and --propose-pr options', () => {
  const defaults = parseCliArgs(['scan']);
  assert.deepEqual(defaults.allowPrRepos, []);
  assert.equal(defaults.proposePr, false);

  const parsed = parseCliArgs([
    'round',
    '--mode',
    'scan',
    '--allow-pr-repo',
    'northpole-dev/holiday-landing,northpole-dev/checkout-legacy',
    '--allow-pr-repo',
    'northpole-dev/third-repo',
    '--propose-pr',
  ]);
  assert.deepEqual(parsed.allowPrRepos, [
    'northpole-dev/holiday-landing',
    'northpole-dev/checkout-legacy',
    'northpole-dev/third-repo',
  ]);
  assert.equal(parsed.proposePr, true);
  assert.ok(HELP_TEXT.includes('--allow-pr-repo'));
  assert.ok(HELP_TEXT.includes('--propose-pr'));
});
