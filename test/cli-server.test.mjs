import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseCliArgs, runCli } from '../curator.mjs';
import { startMuseumServer } from '../lib/server.mjs';

const REPO_ROOT = resolve('.');

test('parseCliArgs handles all subcommands and rejects invalid flags', () => {
  assert.equal(parseCliArgs([]).command, 'help');
  assert.equal(parseCliArgs(['--help']).command, 'help');
  assert.equal(parseCliArgs(['demo']).command, 'demo');
  assert.equal(parseCliArgs(['probe', '--json']).json, true);
  assert.equal(parseCliArgs(['serve', '--port', '0']).port, 0);

  const roundLocal = parseCliArgs(['round', '--mode', 'local', './some-repo']);
  assert.equal(roundLocal.command, 'round');
  assert.equal(roundLocal.roundMode, 'local');
  assert.equal(roundLocal.model, 'aura-2-thalia-en');
  assert.deepEqual(roundLocal.roots, ['./some-repo']);

  assert.throws(() => parseCliArgs(['unknown']), /Unknown command/);
  assert.throws(() => parseCliArgs(['local']), /at least one local Git repository path/);
  assert.throws(() => parseCliArgs(['demo', '--max-commits', '9999']), /between 5 and 200/);
  assert.throws(() => parseCliArgs(['demo', '--out', 'a', '--out', 'b']), /Do not repeat/);
});

test('CLI probe and demo run end-to-end as real Node subprocesses', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'museo-cli-e2e-'));
  try {
    const outDir = join(scratch, 'museum');
    const demoStdout = execFileSync(
      process.execPath,
      [join(REPO_ROOT, 'curator.mjs'), 'demo', '--out', outDir],
      { encoding: 'utf8', timeout: 90_000, windowsHide: true },
    );
    assert.ok(demoStdout.includes('Coal & Commits'));
    assert.ok(demoStdout.includes('Exhibits on display'));
    assert.ok(existsSync(join(outDir, 'receipt.json')));
    assert.ok(existsSync(join(outDir, 'museum-data.js')));
    assert.ok(existsSync(join(outDir, 'archive', 'trail.json')));

    // Verify existing --out fails cleanly without --in-place
    assert.throws(() => {
      execFileSync(
        process.execPath,
        [join(REPO_ROOT, 'curator.mjs'), 'demo', '--out', outDir],
        { encoding: 'utf8', timeout: 30_000, windowsHide: true, stdio: 'pipe' },
      );
    });

    // Verify probe --json works cleanly offline (returns valid JSON)
    const probeJson = execFileSync(
      process.execPath,
      [join(REPO_ROOT, 'curator.mjs'), 'probe', '--json'],
      { encoding: 'utf8', timeout: 30_000, windowsHide: true },
    );
    const parsed = JSON.parse(probeJson);
    assert.ok(parsed.connectors?.github);
    assert.ok(parsed.connectors?.deepgram);
    assert.ok(parsed.connectors?.pinecone);
    assert.ok(parsed.connectors?.box);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('live Museum HTTP server serves API endpoints, hybrid search, static assets, and blocks traversal', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'museo-server-test-'));
  let serverHandle;
  try {
    const outDir = join(scratch, 'museum');
    await runCli(['demo', '--out', outDir]);

    serverHandle = await startMuseumServer({
      dir: outDir,
      host: '127.0.0.1',
      port: 0,
      pineconeTransport: { disabled: true },
    });

    const base = serverHandle.url;

    // 1. /api/health
    const healthRes = await fetch(`${base}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
    assert.ok(healthRes.headers.get('content-security-policy')?.includes("default-src 'self'"));
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.ready, true);
    assert.ok(health.exhibits >= 6);
    assert.equal(health.rounds, 2);

    // 2. /api/museum
    const museumRes = await fetch(`${base}/api/museum`);
    assert.equal(museumRes.status, 200);
    const museum = await museumRes.json();
    assert.equal(museum.source, 'demo');
    assert.ok(museum.exhibits.length >= 6);

    // 3. /api/search (English & Spanish queries)
    const searchResEn = await fetch(`${base}/api/search?q=secret`);
    assert.equal(searchResEn.status, 200);
    const searchDataEn = await searchResEn.json();
    assert.ok(searchDataEn.total >= 1);
    assert.equal(searchDataEn.results[0].exhibit.wing, 'boveda-censurada');

    const searchResEs = await fetch(`${base}/api/search?q=secreto`);
    assert.equal(searchResEs.status, 200);
    const searchDataEs = await searchResEs.json();
    assert.ok(searchDataEs.total >= 1);
    assert.equal(searchDataEs.results[0].exhibit.wing, 'boveda-censurada');

    // 4. /api/exhibits/:id (by ID and by catalogNumber)
    const first = museum.exhibits[0];
    const exRes = await fetch(`${base}/api/exhibits/${encodeURIComponent(first.id)}`);
    assert.equal(exRes.status, 200);
    const exJson = await exRes.json();
    assert.equal(exJson.id, first.id);

    const catRes = await fetch(`${base}/api/exhibits/cat-01`);
    assert.equal(catRes.status, 200);

    // 5. /api/rounds
    const roundsRes = await fetch(`${base}/api/rounds`);
    assert.equal(roundsRes.status, 200);
    const roundsJson = await roundsRes.json();
    assert.equal(roundsJson.rounds.length, 2);

    // 6. Static museum-data.js + security rejections (traversal, method not allowed, non-allowlisted file)
    const dataRes = await fetch(`${base}/museum-data.js`);
    assert.equal(dataRes.status, 200);
    assert.ok((await dataRes.text()).includes('window.__MUSEO_DATA__'));

    const travRes = await fetch(`${base}/%2e%2e/package.json`);
    assert.equal(travRes.status, 404);

    const nonAllowedRes = await fetch(`${base}/curator.mjs`);
    assert.equal(nonAllowedRes.status, 404);

    const postRes = await fetch(`${base}/api/museum`, { method: 'POST' });
    assert.equal(postRes.status, 405);
  } finally {
    if (serverHandle?.server) {
      await new Promise((r) => serverHandle.server.close(r));
    }
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('CLI round runs incrementally across two rounds using persisted state directory', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'museo-round-cli-'));
  try {
    const stateDir = join(scratch, 'state');
    const outDir = join(scratch, 'live');
    const r1 = await runCli(['round', '--mode', 'demo', '--state', stateDir, '--out', outDir]);
    assert.equal(r1.report.rounds.length, 2);
    const countAfter1 = r1.report.exhibits.length;

    // Running another round over the same demo repos should deduplicate existing exhibits cleanly
    const r2 = await runCli(['round', '--mode', 'demo', '--state', stateDir, '--out', outDir]);
    assert.equal(r2.report.rounds.length, 4);
    assert.equal(r2.report.exhibits.length, countAfter1);
    const trail = JSON.parse(readFileSync(join(outDir, 'archive', 'trail.json'), 'utf8'));
    assert.equal(trail.rounds.length, 4);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});
