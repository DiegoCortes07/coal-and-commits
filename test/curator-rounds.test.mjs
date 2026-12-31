import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { curateMuseum } from '../lib/curator.mjs';
import { writeMuseumBundle } from '../lib/bundle.mjs';
import { applyNightlyRound, loadCuratorState, saveCuratorState } from '../lib/rounds.mjs';
import { searchLocalExhibits } from '../lib/search.mjs';
import { CORE_WING_IDS } from '../lib/schema.mjs';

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
    for (const wingId of CORE_WING_IDS) {
      assert.ok(wingsPresent.has(wingId), `demo must include core wing ${wingId}`);
    }

    // Verify zero synthetic secrets survived anywhere in serialized output
    const bundle = writeMuseumBundle(outDir, report, { copyWebAssets: false });
    assert.ok(existsSync(bundle.receiptPath));
    assert.ok(existsSync(bundle.dataScriptPath));
    assert.ok(existsSync(bundle.trailPath));

    // Verify private vault mapping lives ONLY in stateDir (never in public outDir)
    const privateVaultPath = join(stateDir, 'vault-private.json');
    assert.ok(existsSync(privateVaultPath), 'vault-private.json should be written inside stateDir');
    assert.equal(existsSync(join(outDir, 'vault-private.json')), false, 'vault-private.json must NEVER be in public output');
    const privateVault = JSON.parse(readFileSync(privateVaultPath, 'utf8'));
    assert.ok(Array.isArray(privateVault.records) && privateVault.records.length >= 1);

    // Zero-Link Vault Sealing in demo report: NO real 40-char Vault SHA anywhere in serialized report!
    const serializedReport = JSON.stringify(report);
    for (const rec of privateVault.records) {
      assert.match(rec.seal, /^VAULT-SEAL-[A-F0-9]{8}$/);
      assert.match(rec.realSha, /^[a-f0-9]{40}$/i);
      assert.equal(serializedReport.includes(rec.realSha), false, 'Real Vault SHA must NEVER appear in demo report');
    }
    const demoVaultExhibit = report.exhibits.find((e) => e.wing === 'boveda-censurada');
    assert.equal(demoVaultExhibit.evidence.commitUrl, null);
    assert.equal(demoVaultExhibit.evidence.vaultSealed, true);
    assert.match(demoVaultExhibit.evidence.sha, /^VAULT-SEAL-[A-F0-9]{8}$/);
    assert.deepEqual(demoVaultExhibit.evidence.relatedCommits, []);

    // Verify overnightDispatch & Round 2 NEW · PR READY demo preview
    assert.ok(report.overnightDispatch, 'report.overnightDispatch must be present');
    assert.equal(typeof report.overnightDispatch.wokeAt, 'string');
    assert.equal(typeof report.overnightDispatch.headline, 'string');
    assert.ok(Array.isArray(report.overnightDispatch.steps) && report.overnightDispatch.steps.length >= 2);
    assert.ok(report.overnightDispatch.draftPrOpened, 'demo report should showcase a preview Draft PR');
    assert.equal(report.overnightDispatch.draftPrOpened.isDemoPreview, true);
    assert.equal(report.overnightDispatch.draftPrOpened.branch, 'coal-commits/night-fix-ghost-files');

    const ghostWithProposal = report.exhibits.find(
      (e) => e.wing === 'archivo-inmortal' && e.fixProposal?.status === 'demo-preview',
    );
    assert.ok(ghostWithProposal, 'Round 2 archivo-inmortal exhibit should carry demo-preview fixProposal');
    assert.equal(ghostWithProposal.isNewThisRound, true);
    assert.equal(ghostWithProposal.fixProposal.isDemoPreview, true);
    assert.equal(ghostWithProposal.fixProposal.branch, 'coal-commits/night-fix-ghost-files');
    assert.ok(ghostWithProposal.fixProposal.diffPreview.includes('---'));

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
      id: 'fix-eterno--northpole-repo--1111111',
      wing: 'fix-eterno',
      severity: 'media',
      shameScore: 72,
      evidence: { repo: 'northpole/repo', sha: '1111111'.padEnd(40, 'a'), date: '2026-12-01T10:00:00-03:00' },
      audioguide: { mode: 'deepgram', file: 'audio/fix-eterno--northpole-repo--1111111.mp3', script: 'Hola' },
    };
    const ex2 = {
      id: 'boveda-censurada--northpole-repo--2222222',
      wing: 'boveda-censurada',
      severity: 'critica',
      shameScore: 95,
      evidence: { repo: 'northpole/repo', sha: '2222222'.padEnd(40, 'b'), date: '2026-12-02T03:30:00-03:00' },
      audioguide: { mode: 'transcript-webspeech', file: null, script: 'Censurado' },
    };

    const initial = loadCuratorState(stateDir);
    const r1 = applyNightlyRound(initial, {
      source: 'github',
      owner: 'northpole',
      repos: [{ repo: 'northpole/repo', commitsInspected: 12 }],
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
      owner: 'northpole',
      repos: [{ repo: 'northpole/repo', commitsInspected: 15 }],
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
    assert.equal(keptEx1.audioguide.file, 'audio/fix-eterno--northpole-repo--1111111.mp3');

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
        account: 'sprite-elf',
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

      if (target.endsWith('/user')) return makeJson({ login: 'sprite-elf' });
      if (target.includes('/user/repos')) {
        return makeJson([
          {
            full_name: 'sprite-elf/horror-app',
            private: false,
            fork: false,
            archived: false,
            visibility: 'public',
            default_branch: 'main',
            html_url: 'https://github.com/sprite-elf/horror-app',
            owner: { login: 'sprite-elf', type: 'User' },
          },
        ]);
      }
      if (target.includes('/repos/sprite-elf/horror-app/commits?')) {
        return makeJson([
          {
            sha: sha1,
            author: { login: 'sprite-elf', type: 'User' },
            commit: {
              message: 'urgente deploy prod ayuda',
              author: { name: 'Holiday Elf', date: '2026-12-20T03:35:00-03:00' },
            },
          },
          {
            sha: sha2,
            author: { login: 'sprite-elf', type: 'User' },
            commit: {
              message: 'chore: keep old backup',
              author: { name: 'Holiday Elf', date: '2026-12-19T14:00:00-03:00' },
            },
          },
        ]);
      }
      if (target.endsWith(`/commits/${sha1}`)) {
        return makeJson({
          sha: sha1,
          author: { login: 'sprite-elf', type: 'User' },
          commit: {
            message: 'urgente deploy prod ayuda',
            author: { name: 'Holiday Elf', date: '2026-12-20T03:35:00-03:00' },
          },
          files: [{ filename: 'src/server.js', status: 'modified', additions: 12, deletions: 4, patch: '@@ -1 +1 @@\n+retry()' }],
        });
      }
      if (target.endsWith(`/commits/${sha2}`)) {
        return makeJson({
          sha: sha2,
          author: { login: 'sprite-elf', type: 'User' },
          commit: {
            message: 'chore: keep old backup',
            author: { name: 'Holiday Elf', date: '2026-12-19T14:00:00-03:00' },
          },
          files: [{ filename: 'src/index_final_final_v2.html', status: 'added', additions: 20, deletions: 0, patch: '+<h1>hi</h1>' }],
        });
      }
      if (target.includes('/gateway/deepgram/') && options.method === 'POST') {
        return makeBin(Buffer.from('ID3-mock-mp3-audio-bytes'));
      }
      if (target.includes('/gateway/pinecone/') && options.method === 'POST') {
        const payload = JSON.parse(String(options.body || '{}'));
        const count = Array.isArray(payload.vectors) ? payload.vectors.length : 0;
        return makeJson({ upsertedCount: count });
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
    assert.equal(report.owner, 'sprite-elf');
    assert.ok(report.exhibits.length >= 2, `Expected >= 2 exhibits, got ${report.exhibits.length}`);
    assert.equal(report.provenance.audioMode, 'deepgram');
    assert.equal(report.provenance.searchMode, 'pinecone-hybrid');
    assert.equal(report.provenance.pineconeSync.synced, report.exhibits.length);
    assert.equal(report.provenance.archiveMode, 'box');
    assert.equal(report.provenance.boxArchive.archived, true);
    // Private identifiers stay out of the public report
    const publicReport = JSON.stringify(report);
    assert.equal(publicReport.includes('box-file-777'), false);
    assert.equal(publicReport.includes('conn-1'), false);
    assert.equal(report.connectors.box.account, null);
    assert.equal(report.stats.audioGeneratedCount, report.exhibits.length);
    assert.ok(report.exhibits.every((e) => e.audioguide.mode === 'deepgram' && e.audioguide.file.startsWith('audio/')));
    assert.ok(existsSync(join(scratch, report.exhibits[0].audioguide.file)));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('curateMuseum scan hydrates fresh Sprite state from Box memory, saves versioned memory, and opens max 1 Draft PR when authorized', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'museo-box-memory-pr-'));
  try {
    const fakeDiscover = (provider) => ({
      match: 'connected',
      connector: {
        gateway_base_url: `http://sprite.internal/v1/gateway/${provider}/conn-2`,
        account: 'sprite-elf',
      },
    });

    const priorExhibit = {
      id: 'fix-eterno--sprite-elf-old-repo--1111111',
      catalogNumber: 'CAT-01',
      wing: 'fix-eterno',
      title: 'Streak of 4 consecutive fixes',
      subtitle: '4 retries',
      severity: 'media',
      shameScore: 72,
      curatorNote: 'A choreography of optimism and grit across four retries in legacy code.',
      evidence: {
        repo: 'sprite-elf/old-repo',
        sha: '1'.repeat(40),
        shortSha: '1111111',
        commitUrl: 'https://github.com/sprite-elf/old-repo/commit/' + '1'.repeat(40),
        author: 'sprite-elf',
        date: '2026-12-10T15:00:00-03:00',
        localTime: '15:00',
        subject: 'fix',
        files: ['src/old.js'],
        excerpt: 'fix -> fix2',
        relatedCommits: [],
        redacted: false,
        redactionSummary: null,
      },
      metrics: { streakLength: 4 },
      audioguide: {
        language: 'en',
        estimatedSeconds: 20,
        voiceHint: 'aura-2-thalia-en',
        script: 'Prior exhibit narration.',
        file: null,
        mode: 'transcript-webspeech',
      },
      lesson: {
        title: 'Validate locally',
        summary: 'Run tests locally before pushing.',
        whyItMatters: 'Keeps git history clean.',
        targets: ['src/old.js'],
        commands: ['git status'],
        checklist: [
          { id: 'c1', text: 'Run local tests first.' },
          { id: 'c2', text: 'Squash trial commits.' },
          { id: 'c3', text: 'Verify CI passes cleanly.' },
        ],
        guardrail: 'Add a pre-push test hook.',
      },
      tags: ['fix-eterno', 'retries'],
      firstCataloguedRound: 1,
    };

    const boxStoredMemory = {
      version: 1,
      owner: 'sprite-elf',
      updatedAt: '2026-12-29T03:00:00.000Z',
      exhibitsById: { [priorExhibit.id]: priorExhibit },
      reposByName: {
        'sprite-elf/old-repo': {
          repo: 'sprite-elf/old-repo',
          url: 'https://github.com/sprite-elf/old-repo',
          defaultBranch: 'main',
          commitsInspected: 10,
          lastAuditedAt: '2026-12-29T03:00:00.000Z',
        },
      },
      hourlyAllCommits: Array.from({ length: 24 }, (_, h) => (h === 15 ? 10 : 0)),
      rounds: [
        {
          roundId: 'round-001',
          roundNumber: 1,
          timestamp: '2026-12-29T03:00:00.000Z',
          source: 'github',
          reposInspected: 1,
          commitsAudited: 10,
          newExhibits: 1,
          alreadyCatalogued: 0,
          totalExhibitsAfter: 1,
          connectorsUsed: ['github', 'box'],
          boxArchive: null,
          note: 'Round #1 from previous night',
        },
      ],
    };

    const shaGhost = 'c'.repeat(40);
    const boxCalls = [];
    const prCalls = [];

    const makeJson = (data, opts = 200) => {
      const status = typeof opts === 'number' ? opts : opts?.status ?? 200;
      const bytes = Buffer.from(JSON.stringify(data), 'utf8');
      return new Response(bytes, {
        status,
        headers: { 'content-type': 'application/json', 'content-length': String(bytes.byteLength) },
      });
    };

    const fakeRequest = async (url, options = {}) => {
      const target = String(url);
      const method = options.method || 'GET';

      // GitHub read endpoints
      if (method === 'GET' && target.endsWith('/user')) return makeJson({ login: 'sprite-elf' });
      if (method === 'GET' && target.includes('/user/repos')) {
        return makeJson([
          {
            full_name: 'sprite-elf/horror-app',
            private: false,
            fork: false,
            archived: false,
            visibility: 'public',
            default_branch: 'main',
            owner: { login: 'sprite-elf', type: 'User' },
          },
        ]);
      }
      if (method === 'GET' && target.includes('/repos/sprite-elf/horror-app/commits?')) {
        return makeJson([{ sha: shaGhost }]);
      }
      if (method === 'GET' && target.endsWith(`/commits/${shaGhost}`)) {
        return makeJson({
          sha: shaGhost,
          author: { login: 'sprite-elf', type: 'User' },
          commit: {
            message: 'chore: keep backup file',
            author: { name: 'Holiday Elf', date: '2026-12-30T02:15:00-03:00' },
          },
          files: [{ filename: 'src/app_old.js', status: 'added', additions: 10, deletions: 0, patch: '+// old' }],
        });
      }

      // GitHub Draft PR endpoints
      if (method === 'GET' && target.endsWith('/git/ref/heads/main')) {
        return makeJson({ object: { sha: shaGhost } });
      }
      if (method === 'POST' && target.endsWith('/git/refs')) {
        prCalls.push({ method, target, body: JSON.parse(options.body) });
        return makeJson({ ref: JSON.parse(options.body).ref }, { status: 201 });
      }
      if (method === 'GET' && target.includes('/contents/')) {
        if (target.includes('src/app_old.js')) return makeJson({ sha: 'ghost-sha-1' });
        return new Response('Not Found', { status: 404 });
      }
      if (method === 'DELETE' && target.includes('/contents/')) {
        prCalls.push({ method, target, body: JSON.parse(options.body) });
        return makeJson({ commit: { sha: 'del-1' } });
      }
      if (method === 'PUT' && target.includes('/contents/')) {
        prCalls.push({ method, target, body: JSON.parse(options.body) });
        return makeJson({ content: { path: '.gitignore' } }, { status: 201 });
      }
      if (method === 'POST' && target.endsWith('/pulls')) {
        const body = JSON.parse(options.body);
        prCalls.push({ method, target, body });
        return makeJson(
          {
            number: 99,
            html_url: 'https://github.com/sprite-elf/horror-app/pull/99',
            title: body.title,
            draft: body.draft,
            created_at: '2026-12-30T03:05:00Z',
          },
          { status: 201 },
        );
      }

      // Deepgram & Pinecone
      if (target.includes('/gateway/deepgram/') && method === 'POST') {
        return new Response(Buffer.from('ID3-mp3'), {
          status: 200,
          headers: { 'content-type': 'audio/mpeg' },
        });
      }
      if (target.includes('/gateway/pinecone/') && method === 'POST') {
        return makeJson({ upsertedCount: 3 });
      }

      // Box bidirectional memory + dossier archival
      if (method === 'GET' && target.includes('/2.0/folders/0/items')) {
        boxCalls.push({ method, target });
        return makeJson({
          entries: [{ id: 'mem-file-888', name: 'coal-commits-memory.json', type: 'file' }],
        });
      }
      if (method === 'GET' && target.endsWith('/2.0/files/mem-file-888/content')) {
        boxCalls.push({ method, target });
        return makeJson(boxStoredMemory);
      }
      if (method === 'POST' && target.endsWith('/upload/files/mem-file-888/content')) {
        boxCalls.push({ method, target });
        return makeJson({ entries: [{ id: 'mem-file-888', name: 'coal-commits-memory.json' }] }, { status: 201 });
      }
      if (method === 'POST' && target.endsWith('/upload/files/content')) {
        boxCalls.push({ method, target });
        return makeJson({ entries: [{ id: 'dossier-file-999', name: 'coal-commits-round-002.json' }] }, { status: 201 });
      }

      throw new Error(`Unexpected mock request: ${method} ${target}`);
    };

    // Fresh stateDir (0 local rounds!) -> must hydrate from Box memory!
    const { report } = await curateMuseum(
      {
        mode: 'scan',
        audioOutputDir: scratch,
        stateDir: join(scratch, 'fresh-state'),
        usePartnerConnectors: true,
        proposePr: true,
        allowPrRepos: ['sprite-elf/horror-app'],
      },
      { discover: fakeDiscover, request: fakeRequest },
    );

    // Hydrated round 1 from Box + ran round 2!
    assert.equal(report.rounds.length, 2);
    assert.equal(report.overnightDispatch.memorySource, 'box');
    assert.ok(report.exhibits.some((e) => e.id === priorExhibit.id), 'Prior exhibit from Box memory must be preserved');
    assert.ok(report.exhibits.some((e) => e.wing === 'archivo-inmortal' && e.isNewThisRound === true));

    // Versioned memory save call hit POST /upload/files/mem-file-888/content
    assert.ok(
      boxCalls.some((c) => c.method === 'POST' && c.target.endsWith('/upload/files/mem-file-888/content')),
      'Expected versioned Box memory upload to /2.0/files/mem-file-888/content',
    );

    // Max 1 Draft PR opened with draft: true
    const openedPrs = prCalls.filter((c) => c.method === 'POST' && c.target.endsWith('/pulls'));
    assert.equal(openedPrs.length, 1);
    assert.equal(openedPrs[0].body.draft, true);
    assert.equal(report.overnightDispatch.draftPrOpened?.prNumber, 99);
    assert.equal(report.overnightDispatch.draftPrOpened?.isDemoPreview, false);
    assert.equal(report.rounds[1].draftPr?.prNumber, 99);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});
