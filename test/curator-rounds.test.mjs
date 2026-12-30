import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { curateMuseum } from '../lib/curator.mjs';
import { writeMuseumBundle } from '../lib/bundle.mjs';
import { applyNightlyRound, loadCuratorState, saveCuratorState } from '../lib/rounds.mjs';
import { searchLocalExhibits } from '../lib/search.mjs';
import { VALID_WING_IDS } from '../lib/schema.mjs';

test('curateMuseum demo builds all 6 vitrinas, 2 nightly rounds, valid receipt SHA-256, and zero leaked secrets', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'museo-demo-test-'));
  try {
    const stateDir = join(scratch, 'state');
    const outDir = join(scratch, 'out');
    const { report } = await curateMuseum({ mode: 'demo', stateDir });

    assert.equal(report.source, 'demo');
    assert.equal(report.title, 'Coal & Commits');
    assert.equal(report.subtitle, "Santa's Archive of Questionable Git History");
    assert.equal(report.rounds.length, 2, 'demo should showcase 2 curatorial rounds');
    assert.match(report.receiptSha256, /^[a-f0-9]{64}$/);
    assert.equal(report.provenance.zeroTokensOnDisk, true);
    assert.ok(report.stats.redactedSecretsCount >= 1);
    assert.equal(report.stats.hourlyAllCommits.length, 24);
    assert.ok(report.stats.hourlyAllCommits[3] >= 1, 'hour 03 should have late-night commit');
    assert.ok(report.exhibits.every((e) => e.audioguide.language === 'en' && e.audioguide.voiceHint === 'aura-2-thalia-en'));

    const wingsPresent = new Set(report.exhibits.map((e) => e.wing));
    for (const wingId of VALID_WING_IDS) {
      assert.ok(wingsPresent.has(wingId), `demo must include wing ${wingId}`);
    }

    // Verify zero synthetic secrets survived anywhere in serialized output
    const bundle = writeMuseumBundle(outDir, report, { copyWebAssets: false });
    assert.ok(existsSync(bundle.receiptPath));
    assert.ok(existsSync(bundle.dataScriptPath));
    assert.ok(existsSync(bundle.trailPath));

    const dataScript = readFileSync(bundle.dataScriptPath, 'utf8');
    assert.ok(dataScript.includes('window.__MUSEO_DATA__ ='));
    assert.ok(dataScript.includes('[REDACTED · '), 'redacted English mask should appear in demo Vault exhibit');
    assert.ok(!dataScript.includes('AKIADEMOMUSEO0000123'), 'raw synthetic AWS key must never appear');
    assert.ok(!dataScript.includes('DemoMuseoFakeKey9988776655'), 'raw synthetic Stripe key must never appear');

    // Search works directly over demo exhibits in BOTH English and Spanish
    const vaultHitsEn = searchLocalExhibits(report.exhibits, { q: 'secret env' });
    assert.ok(vaultHitsEn.results.length >= 1);
    assert.equal(vaultHitsEn.results[0].exhibit.wing, 'boveda-censurada');

    const vaultHitsEs = searchLocalExhibits(report.exhibits, { q: 'secreto env' });
    assert.ok(vaultHitsEs.results.length >= 1);
    assert.equal(vaultHitsEs.results[0].exhibit.wing, 'boveda-censurada');

    const nightHitsEn = searchLocalExhibits(report.exhibits, { q: 'midnight 3am' });
    assert.ok(nightHitsEn.results.length >= 1);
    assert.equal(nightHitsEn.results[0].exhibit.wing, 'madrugada-panico');

    const nightHitsEs = searchLocalExhibits(report.exhibits, { q: 'madrugada 3am' });
    assert.ok(nightHitsEs.results.length >= 1);
    assert.equal(nightHitsEs.results[0].exhibit.wing, 'madrugada-panico');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('nightly rounds deduplicate already-catalogued exhibits and preserve Deepgram audio metadata', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'museo-rounds-test-'));
  try {
    const stateDir = join(scratch, 'state');
    const ex1 = {
      id: 'fix-eterno--diego-repo--1111111',
      wing: 'fix-eterno',
      severity: 'media',
      shameScore: 72,
      evidence: { repo: 'diego/repo', sha: '1111111'.padEnd(40, 'a'), date: '2026-12-01T10:00:00-03:00' },
      audioguide: { mode: 'deepgram', file: 'audio/fix-eterno--diego-repo--1111111.mp3', script: 'Hola' },
    };
    const ex2 = {
      id: 'boveda-censurada--diego-repo--2222222',
      wing: 'boveda-censurada',
      severity: 'critica',
      shameScore: 95,
      evidence: { repo: 'diego/repo', sha: '2222222'.padEnd(40, 'b'), date: '2026-12-02T03:30:00-03:00' },
      audioguide: { mode: 'transcript-webspeech', file: null, script: 'Censurado' },
    };

    const initial = loadCuratorState(stateDir);
    const r1 = applyNightlyRound(initial, {
      source: 'github',
      owner: 'diego',
      repos: [{ repo: 'diego/repo', commitsInspected: 12 }],
      newExhibits: [ex1],
      connectorsUsed: ['github', 'deepgram'],
      timestamp: '2026-12-29T03:00:00.000Z',
    });
    saveCuratorState(stateDir, r1.state, r1.roundRecord);
    assert.equal(r1.roundRecord.newExhibits, 1);
    assert.equal(r1.exhibits.length, 1);
    assert.equal(r1.exhibits[0].catalogNumber, 'CAT-01');

    // Reload from disk and run round 2 with ex1 repeated (without audio) + ex2 new
    const reloaded = loadCuratorState(stateDir);
    const r2 = applyNightlyRound(reloaded, {
      source: 'github',
      owner: 'diego',
      repos: [{ repo: 'diego/repo', commitsInspected: 15 }],
      newExhibits: [
        { ...ex1, audioguide: { mode: 'transcript-webspeech', file: null, script: 'Hola' } },
        ex2,
      ],
      connectorsUsed: ['github', 'pinecone', 'box'],
      timestamp: '2026-12-30T03:00:00.000Z',
    });
    saveCuratorState(stateDir, r2.state, r2.roundRecord);

    assert.equal(r2.roundRecord.roundNumber, 2);
    assert.equal(r2.roundRecord.newExhibits, 1, 'should add only ex2 as new');
    assert.equal(r2.roundRecord.alreadyCatalogued, 1, 'should recognize ex1 as already catalogued');
    assert.equal(r2.exhibits.length, 2);
    // Critica severity ranks CAT-01 ahead of media CAT-02
    assert.equal(r2.exhibits[0].id, ex2.id);
    assert.equal(r2.exhibits[0].catalogNumber, 'CAT-01');
    // Previously synthesized Deepgram MP3 on ex1 must be preserved across rounds!
    const keptEx1 = r2.exhibits.find((e) => e.id === ex1.id);
    assert.equal(keptEx1.audioguide.mode, 'deepgram');
    assert.equal(keptEx1.audioguide.file, 'audio/fix-eterno--diego-repo--1111111.mp3');

    const logLines = readFileSync(join(stateDir, 'rounds.jsonl'), 'utf8').trim().split('\n');
    assert.equal(logLines.length, 2);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('curateMuseum scan integrates mocked Sprite connectors (GitHub + Deepgram + Pinecone + Box)', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'museo-scan-mock-'));
  try {
    const fakeDiscover = (provider) => ({
      match: 'connected',
      connector: {
        gateway_base_url: `http://sprite.internal/v1/gateway/${provider}/conn-1`,
        account: 'diego-sprite',
      },
    });

    const sha1 = 'a'.repeat(40);
    const sha2 = 'b'.repeat(40);
    const fakeRequest = async (url, options = {}) => {
      const target = String(url);
      const makeJson = (data) => {
        const bytes = Buffer.from(JSON.stringify(data), 'utf8');
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json', 'content-length': String(bytes.byteLength) }),
          body: new ReadableStream({
            start(c) {
              c.enqueue(bytes);
              c.close();
            },
          }),
        };
      };
      const makeBin = (buf) => ({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'audio/mpeg', 'content-length': String(buf.byteLength) }),
        body: new ReadableStream({
          start(c) {
            c.enqueue(buf);
            c.close();
          },
        }),
      });

      if (target.endsWith('/user')) return makeJson({ login: 'diego-sprite' });
      if (target.includes('/user/repos')) {
        return makeJson([
          {
            full_name: 'diego-sprite/horror-app',
            private: false,
            fork: false,
            archived: false,
            visibility: 'public',
            default_branch: 'main',
            html_url: 'https://github.com/diego-sprite/horror-app',
            owner: { login: 'diego-sprite', type: 'User' },
          },
        ]);
      }
      if (target.includes('/repos/diego-sprite/horror-app/commits?')) {
        return makeJson([
          {
            sha: sha1,
            author: { login: 'diego-sprite', type: 'User' },
            commit: {
              message: 'urgente deploy prod ayuda',
              author: { name: 'Diego', date: '2026-12-20T03:35:00-03:00' },
            },
          },
          {
            sha: sha2,
            author: { login: 'diego-sprite', type: 'User' },
            commit: {
              message: 'chore: keep old backup',
              author: { name: 'Diego', date: '2026-12-19T14:00:00-03:00' },
            },
          },
        ]);
      }
      if (target.endsWith(`/commits/${sha1}`)) {
        return makeJson({
          sha: sha1,
          author: { login: 'diego-sprite', type: 'User' },
          commit: {
            message: 'urgente deploy prod ayuda',
            author: { name: 'Diego', date: '2026-12-20T03:35:00-03:00' },
          },
          files: [{ filename: 'src/server.js', status: 'modified', additions: 12, deletions: 4, patch: '@@ -1 +1 @@\n+retry()' }],
        });
      }
      if (target.endsWith(`/commits/${sha2}`)) {
        return makeJson({
          sha: sha2,
          author: { login: 'diego-sprite', type: 'User' },
          commit: {
            message: 'chore: keep old backup',
            author: { name: 'Diego', date: '2026-12-19T14:00:00-03:00' },
          },
          files: [{ filename: 'src/index_final_final_v2.html', status: 'added', additions: 20, deletions: 0, patch: '+<h1>hi</h1>' }],
        });
      }
      if (target.includes('/gateway/deepgram/') && options.method === 'POST') {
        return makeBin(Buffer.from('ID3-mock-mp3-audio-bytes'));
      }
      if (target.includes('/gateway/pinecone/') && options.method === 'POST') {
        return makeJson({ upsertedCount: 2 });
      }
      if (target.includes('/gateway/box/') && options.method === 'POST') {
        return makeJson({ entries: [{ id: 'box-file-777', name: 'coal-commits-round-001.json' }] });
      }
      throw new Error(`Unexpected mock request: ${target}`);
    };

    const { report } = await curateMuseum(
      {
        mode: 'scan',
        audioOutputDir: scratch,
        stateDir: join(scratch, 'state'),
        usePartnerConnectors: true,
      },
      { discover: fakeDiscover, request: fakeRequest },
    );

    assert.equal(report.source, 'github');
    assert.equal(report.owner, 'diego-sprite');
    assert.equal(report.exhibits.length, 2);
    assert.equal(report.provenance.audioMode, 'deepgram');
    assert.equal(report.provenance.searchMode, 'pinecone-hybrid');
    assert.equal(report.provenance.pineconeSync.synced, 2);
    assert.equal(report.provenance.archiveMode, 'box');
    assert.equal(report.provenance.boxArchive.fileId, 'box-file-777');
    assert.equal(report.stats.audioGeneratedCount, 2);
    assert.ok(report.exhibits.every((e) => e.audioguide.mode === 'deepgram' && e.audioguide.file.startsWith('audio/')));
    assert.ok(existsSync(join(scratch, report.exhibits[0].audioguide.file)));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});
