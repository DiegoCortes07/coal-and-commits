import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, readFile, rm } from 'node:fs/promises';

import { CONNECTOR_STATUS } from '../lib/schema.mjs';
import {
  validateGatewayUrl,
  buildGatewayUrl,
  discoverSpriteConnector,
  gatewayRequest,
  probeAllConnectors,
  scanGitHubViaSprite,
  proposeDraftPrViaSprite,
  synthesizeAudioguides,
  computeDeterministicVector,
  indexExhibitsInPinecone,
  searchPinecone,
  archiveDossierToBox,
  loadMemoryFromBox,
  saveMemoryToBox,
} from '../lib/connectors/index.mjs';
import {
  normalizeQueryText,
  buildSearchIndex,
  searchLocalExhibits,
  hybridSearchExhibits,
} from '../lib/search.mjs';

function jsonResponse(payload, { status = 200, headers = {} } = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

function binaryResponse(bytes, { status = 200, contentType = 'audio/mpeg', headers = {} } = {}) {
  return new Response(bytes, {
    status,
    headers: { 'content-type': contentType, ...headers },
  });
}

const SAMPLE_EXHIBITS = [
  {
    id: 'gran-commit-unico--demo-app--1111111',
    wing: 'gran-commit-unico',
    title: 'El Monolito del Viernes: 34 archivos bajo «update»',
    severity: 'alta',
    curatorNote: 'Un solo commit comprimió tres semanas de trabajo sin explicación.',
    tags: ['monolito', 'update', 'refactor'],
    evidence: {
      repo: 'curador/demo-app',
      sha: '1111111aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      shortSha: '1111111',
      date: '2026-11-10T18:20:00-03:00',
      subject: 'update',
      files: ['src/app.js', 'src/billing.js', 'src/auth.js'],
    },
    lesson: {
      title: 'Commits atómicos con contexto',
      summary: 'Divide cambios grandes por intención revisable.',
    },
    audioguide: {
      script: 'Bienvenidos a la Sala Uno. Aquí yace un monolito bautizado apenas como update.',
      mode: 'browser-tts',
    },
  },
  {
    id: 'fix-eterno--demo-app--2222222',
    wing: 'fix-eterno',
    title: 'Racha de siete intentos: «fix ahora si»',
    severity: 'media',
    curatorNote: 'Siete commits consecutivos rogándole al CI que pase.',
    tags: ['fix', 'ci', 'racha'],
    evidence: {
      repo: 'curador/demo-app',
      sha: '2222222bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      shortSha: '2222222',
      date: '2026-11-11T15:10:00-03:00',
      subject: 'fix ahora si de verdad',
      files: ['.github/workflows/ci.yml'],
    },
    lesson: {
      title: 'Valida localmente antes de empujar',
      summary: 'Usa hooks y pruebas locales para cortar bucles de prueba y error.',
    },
    audioguide: {
      script: 'En la Sala Dos escuchamos el eco de siete fixes seguidos.',
      mode: 'browser-tts',
    },
  },
  {
    id: 'archivo-inmortal--legacy-web--3333333',
    wing: 'archivo-inmortal',
    title: 'Archivo fantasma: checkout_final_v2_old.js',
    severity: 'media',
    curatorNote: 'Versionado manual dentro de un repositorio Git.',
    tags: ['final', 'old', 'fantasma'],
    evidence: {
      repo: 'curador/legacy-web',
      sha: '3333333ccccccccccccccccccccccccccccccccc',
      shortSha: '3333333',
      date: '2026-11-12T11:05:00-03:00',
      subject: 'add checkout_final_v2_old.js',
      files: ['src/checkout_final_v2_old.js'],
    },
    lesson: {
      title: 'Confía en ramas e historial de Git',
      summary: 'Elimina copias paralelas que confunden a futuros mantenedores.',
    },
    audioguide: {
      script: 'La Sala Tres exhibe copias que jamás debieron existir junto a Git.',
      mode: 'browser-tts',
    },
  },
  {
    id: 'madrugada-panico--demo-app--4444444',
    wing: 'madrugada-panico',
    title: 'Despliegue a las 03:42 hora local',
    severity: 'alta',
    curatorNote: 'Hotfix nocturno directamente sobre la rama principal.',
    tags: ['nocturno', 'hotfix'],
    evidence: {
      repo: 'curador/demo-app',
      sha: '4444444ddddddddddddddddddddddddddddddddd',
      shortSha: '4444444',
      date: '2026-11-14T03:42:18-03:00',
      subject: 'hotfix urgente produccion',
      files: ['src/server.js'],
    },
    lesson: {
      title: 'Congela despliegues sin revisión de madrugada',
      summary: 'Automatiza rollbacks en lugar de editar producción a las tres de la mañana.',
    },
    audioguide: {
      script: 'Son las tres y cuarenta y dos de la mañana en la Sala Cuatro.',
      mode: 'browser-tts',
    },
  },
  {
    id: 'borrar-y-pegar--legacy-web--5555555',
    wing: 'borrar-y-pegar',
    title: 'Revert del revert del módulo de pagos',
    severity: 'alta',
    curatorNote: 'Ida y vuelta en menos de veinte minutos.',
    tags: ['revert', 'pendulo'],
    evidence: {
      repo: 'curador/legacy-web',
      sha: '5555555eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
      shortSha: '5555555',
      date: '2026-11-15T16:30:00-03:00',
      subject: 'Revert "Revert "remove legacy tax calc""',
      files: ['src/tax.js'],
    },
    lesson: {
      title: 'Feature flags antes que péndulos de revert',
      summary: 'Controla activaciones progresivas sin reescribir la historia.',
    },
    audioguide: {
      script: 'En la Sala Cinco, lo borrado vuelve como búmeran.',
      mode: 'browser-tts',
    },
  },
  {
    id: 'boveda-censurada--demo-app--6666666',
    wing: 'boveda-censurada',
    title: 'Credencial detectada y censurada en .env.production',
    severity: 'critica',
    curatorNote: 'Hallazgo censurado en origen sin exponer el valor.',
    tags: ['censurado', 'credencial', 'seguridad'],
    evidence: {
      repo: 'curador/demo-app',
      sha: '6666666fffffffffffffffffffffffffffffffff',
      shortSha: '6666666',
      date: '2026-11-16T09:15:00-03:00',
      subject: 'add config',
      files: ['.env.production'],
      excerpt: 'API_KEY=[CENSURADO]',
    },
    lesson: {
      title: 'Rotación inmediata y secretos fuera del repositorio',
      summary: 'Usa gestores de secretos y escaneo pre-commit.',
    },
    audioguide: {
      script: 'Bienvenido a la Bóveda Censurada. Ningún valor sensible se pronuncia aquí.',
      mode: 'browser-tts',
    },
  },
];

test('validateGatewayUrl accepts only exact http://sprite.internal/v1/gateway/<provider>[/<connId>] URLs', () => {
  const plain = validateGatewayUrl('github', 'http://sprite.internal/v1/gateway/github');
  assert.ok(plain instanceof URL);
  assert.equal(plain.href, 'http://sprite.internal/v1/gateway/github');

  const withSlash = validateGatewayUrl('github', 'http://sprite.internal/v1/gateway/github/');
  assert.equal(withSlash?.href, 'http://sprite.internal/v1/gateway/github');

  const withConn = validateGatewayUrl('deepgram', 'http://sprite.internal/v1/gateway/deepgram/conn_123-ab/');
  assert.equal(withConn?.href, 'http://sprite.internal/v1/gateway/deepgram/conn_123-ab');

  // Reject external hosts, HTTPS, userinfo, traversal, ports, queries, mismatched providers
  const invalidUrls = [
    'https://api.github.com',
    'https://sprite.internal/v1/gateway/github',
    'http://evil.internal/v1/gateway/github',
    'http://user:pass@sprite.internal/v1/gateway/github',
    'http://token@sprite.internal/v1/gateway/github',
    'http://sprite.internal:8080/v1/gateway/github',
    'http://sprite.internal/v1/gateway/github/../box',
    'http://sprite.internal/v1/gateway/github/..',
    'http://sprite.internal/v1/gateway/github/conn/extra',
    'http://sprite.internal/v1/gateway/github?foo=bar',
    'http://sprite.internal/v1/gateway/github#frag',
    'http://sprite.internal/v1/gateway/pinecone',
  ];
  for (const candidate of invalidUrls) {
    assert.equal(validateGatewayUrl('github', candidate), null, `should reject ${candidate}`);
  }
  assert.equal(validateGatewayUrl('../bad', 'http://sprite.internal/v1/gateway/github'), null);
});

test('buildGatewayUrl preserves connection-id segment and blocks traversal', () => {
  const gateway = validateGatewayUrl('github', 'http://sprite.internal/v1/gateway/github/conn_99');
  const url = buildGatewayUrl(gateway, '/user/repos', { visibility: 'public', page: 2 });
  assert.equal(
    url.href,
    'http://sprite.internal/v1/gateway/github/conn_99/user/repos?visibility=public&page=2',
  );
  assert.throws(() => buildGatewayUrl(gateway, '/../../box/files'), /traversal|invalid/i);
});

test('discoverSpriteConnector and probeAllConnectors handle connected, offline ENOENT, and invalid gateway', () => {
  const connected = discoverSpriteConnector('github', {
    execFileSync: () =>
      JSON.stringify({
        match: 'connected',
        connector: {
          gateway_base_url: 'http://sprite.internal/v1/gateway/github/conn_gh1',
          account: 'northpole',
          secret_should_not_appear: 'ghp_SUPERSECRET_SHOULD_NOT_LEAK',
        },
      }),
  });
  assert.equal(connected.provider, 'github');
  assert.equal(connected.status, CONNECTOR_STATUS.CONNECTED);
  assert.equal(connected.gatewayBaseUrl, 'http://sprite.internal/v1/gateway/github/conn_gh1');
  assert.equal(connected.connectionPath, '/v1/gateway/github/conn_gh1');
  assert.equal(connected.account, 'northpole');
  assert.equal(JSON.stringify(connected).includes('ghp_SUPERSECRET'), false);

  const badGateway = discoverSpriteConnector('github', {
    execFileSync: () =>
      JSON.stringify({
        match: 'connected',
        connector: { gateway_base_url: 'https://api.github.com' },
      }),
  });
  assert.equal(badGateway.status, CONNECTOR_STATUS.ERROR);
  assert.equal(badGateway.gatewayBaseUrl, null);

  const probeOffline = probeAllConnectors({
    execFileSync: () => {
      const err = new Error('spawn sprite-env ENOENT');
      err.code = 'ENOENT';
      throw err;
    },
  });
  assert.equal(probeOffline.spriteRuntime, false);
  assert.equal(probeOffline.connectedCount, 0);
  assert.deepEqual(
    probeOffline.list.map((c) => c.provider),
    ['github', 'deepgram', 'pinecone', 'box'],
  );
  for (const item of probeOffline.list) {
    assert.equal(item.status, CONNECTOR_STATUS.OFFLINE);
    assert.equal(item.gatewayBaseUrl, null);
  }
});

test('gatewayRequest rejects Authorization headers, external URLs, redirects, and oversized streams', async () => {
  const url = 'http://sprite.internal/v1/gateway/github/user';

  await assert.rejects(
    () =>
      gatewayRequest(
        'https://api.github.com/user',
        { method: 'GET' },
        async () => jsonResponse({ login: 'x' }),
      ),
    /gateway|origin|sprite\.internal/i,
  );

  await assert.rejects(
    () =>
      gatewayRequest(
        url,
        { method: 'GET', headers: { Authorization: 'Bearer ghp_nope' } },
        async () => jsonResponse({ login: 'x' }),
      ),
    /authorization/i,
  );

  let seenInit = null;
  const okRes = await gatewayRequest(
    url,
    { method: 'GET', redirect: 'follow' },
    async (_u, init) => {
      seenInit = init;
      return jsonResponse({ login: 'curador' });
    },
  );
  assert.equal(seenInit.redirect, 'error');
  assert.deepEqual(okRes.json(), { login: 'curador' });

  // Declared content-length overflow
  await assert.rejects(
    () =>
      gatewayRequest(
        url,
        { method: 'GET', maxBytes: 16 },
        async () =>
          new Response('01234567890123456789', {
            status: 200,
            headers: { 'content-length': '20' },
          }),
      ),
    /size|bytes|limit/i,
  );

  // Streamed chunk overflow without content-length must cancel reader
  let cancelled = false;
  await assert.rejects(
    () =>
      gatewayRequest(
        url,
        { method: 'GET', maxBytes: 10 },
        async () => {
          const stream = new ReadableStream({
            start(controller) {
              controller.enqueue(new Uint8Array([1, 2, 3, 4, 5, 6]));
              controller.enqueue(new Uint8Array([7, 8, 9, 10, 11, 12]));
            },
            cancel() {
              cancelled = true;
            },
          });
          return new Response(stream, { status: 200 });
        },
      ),
    /size|bytes|limit/i,
  );
  assert.equal(cancelled, true);
});

test('scanGitHubViaSprite scans public owned repos via gateway, preserves date offset, and caps patch at 12 KiB', async () => {
  // Fails closed when not connected
  await assert.rejects(
    () =>
      scanGitHubViaSprite(
        {},
        {
          discover: () => ({
            provider: 'github',
            status: CONNECTOR_STATUS.OFFLINE,
            gatewayBaseUrl: null,
            connectionPath: null,
            account: null,
            detail: 'offline',
          }),
        },
      ),
    /github|conectado|unavailable/i,
  );

  const requests = [];
  const hugePatch = '+' + 'x'.repeat(20_000);
  const sha = 'a'.repeat(40);
  const discover = () => ({
    match: 'connected',
    connector: {
      gateway_base_url: 'http://sprite.internal/v1/gateway/github/conn_abc',
      account: 'curador',
    },
  });

  const request = async (url, init) => {
    const href = String(url);
    requests.push({ href, method: init.method, headers: init.headers });
    assert.equal(init.method, 'GET');
    assert.equal(init.redirect, 'error');
    for (const key of Object.keys(init.headers || {})) {
      assert.notEqual(key.toLowerCase(), 'authorization');
    }

    if (href === 'http://sprite.internal/v1/gateway/github/conn_abc/user') {
      return jsonResponse({ login: 'curador' });
    }
    if (href.startsWith('http://sprite.internal/v1/gateway/github/conn_abc/user/repos?')) {
      return jsonResponse([
        {
          full_name: 'curador/public-ok',
          private: false,
          fork: false,
          archived: false,
          visibility: 'public',
          default_branch: 'main',
          owner: { login: 'curador', type: 'User' },
        },
        {
          full_name: 'curador/is-fork',
          private: false,
          fork: true,
          archived: false,
          visibility: 'public',
          owner: { login: 'curador', type: 'User' },
        },
        {
          full_name: 'curador/is-private',
          private: true,
          fork: false,
          archived: false,
          visibility: 'private',
          owner: { login: 'curador', type: 'User' },
        },
        {
          full_name: 'curador/is-archived',
          private: false,
          fork: false,
          archived: true,
          visibility: 'public',
          owner: { login: 'curador', type: 'User' },
        },
        {
          full_name: 'other/foreign-repo',
          private: false,
          fork: false,
          archived: false,
          visibility: 'public',
          owner: { login: 'other', type: 'User' },
        },
      ]);
    }
    if (href.startsWith('http://sprite.internal/v1/gateway/github/conn_abc/repos/curador/public-ok/commits?')) {
      return jsonResponse([{ sha }]);
    }
    if (href === `http://sprite.internal/v1/gateway/github/conn_abc/repos/curador/public-ok/commits/${sha}`) {
      return jsonResponse({
        sha,
        commit: {
          message: 'hotfix a las 3am\n\ndetalle',
          author: { name: 'Curador', date: '2026-11-14T03:42:18-03:00' },
        },
        author: { login: 'curador' },
        files: [
          {
            filename: 'src/big.js',
            status: 'modified',
            additions: 500,
            deletions: 12,
            patch: hugePatch,
          },
        ],
      });
    }
    throw new Error(`Unexpected URL: ${href}`);
  };

  const scan = await scanGitHubViaSprite({ maxRepos: 5, maxCommitsPerRepo: 10 }, { discover, request });
  assert.equal(scan.login, 'curador');
  assert.equal(scan.reposScanned, 1);
  assert.equal(scan.repos.length, 1);
  assert.equal(scan.repos[0].repo, 'curador/public-ok');
  assert.equal(scan.repos[0].commitsInspected, 1);
  const commit = scan.repos[0].commits[0];
  assert.equal(commit.date, '2026-11-14T03:42:18-03:00');
  assert.equal(commit.files[0].path, 'src/big.js');
  assert.ok(Buffer.byteLength(commit.files[0].patch, 'utf8') <= 12 * 1024);

  // Explicit repo owned by someone else must be rejected
  await assert.rejects(
    () => scanGitHubViaSprite({ repo: 'someone/else' }, { discover, request }),
    /owned|conectado|owner/i,
  );
});

test('synthesizeAudioguides degrades offline, writes MP3 clips online, and tolerates single-clip failure', async () => {
  const offline = await synthesizeAudioguides(SAMPLE_EXHIBITS.slice(0, 2), os.tmpdir(), {
    discover: () => ({
      provider: 'deepgram',
      status: CONNECTOR_STATUS.OFFLINE,
      gatewayBaseUrl: null,
      connectionPath: null,
      account: null,
      detail: 'offline',
    }),
  });
  assert.equal(offline.synthesized, 0);
  assert.equal(offline.skipped, 2);
  assert.deepEqual(offline.results, []);
  assert.ok(offline.warnings.length >= 1);

  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'museo-deepgram-'));
  try {
    let callCount = 0;
    const online = await synthesizeAudioguides(SAMPLE_EXHIBITS.slice(0, 2), tmpDir, {
      model: 'aura-2-celeste-es',
      discover: () => ({
        match: 'connected',
        connector: { gateway_base_url: 'http://sprite.internal/v1/gateway/deepgram/dg_1' },
      }),
      request: async (url, init) => {
        callCount += 1;
        assert.equal(init.method, 'POST');
        assert.equal(
          String(url),
          'http://sprite.internal/v1/gateway/deepgram/dg_1/v1/speak?model=aura-2-celeste-es&encoding=mp3',
        );
        if (callCount === 2) {
          return new Response('rate limited', { status: 429 });
        }
        const body = JSON.parse(init.body);
        assert.ok(body.text.includes('Sala Uno'));
        return binaryResponse(Buffer.from('ID3-FAKE-MP3-AUDIO-DATA'));
      },
    });

    assert.equal(online.synthesized, 1);
    assert.equal(online.skipped, 1);
    assert.equal(online.results.length, 1);
    assert.equal(online.warnings.length, 1);
    assert.equal(online.results[0].audioguide.mode, 'deepgram');
    assert.equal(online.results[0].audioguide.file, `audio/${SAMPLE_EXHIBITS[0].id}.mp3`);
    assert.equal(online.results[0].audioguide.model, 'aura-2-celeste-es');
    // Original exhibit must not be mutated
    assert.equal(SAMPLE_EXHIBITS[0].audioguide.mode, 'browser-tts');

    const written = await readFile(path.join(tmpDir, 'audio', `${SAMPLE_EXHIBITS[0].id}.mp3`), 'utf8');
    assert.equal(written, 'ID3-FAKE-MP3-AUDIO-DATA');
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test('Pinecone connector computes deterministic unit vectors, upserts secret-free metadata, queries, and degrades offline', async () => {
  const v1 = computeDeterministicVector('Madrugada de Pánico hotfix producción 03:42', 64);
  const v2 = computeDeterministicVector('Madrugada de Pánico hotfix producción 03:42', 64);
  const v3 = computeDeterministicVector('archivo fantasma checkout backup copia', 64);
  const vEmpty = computeDeterministicVector('', 64);

  assert.equal(v1.length, 64);
  assert.deepEqual(v1, v2);
  const norm = Math.sqrt(v1.reduce((acc, x) => acc + x * x, 0));
  assert.ok(Math.abs(norm - 1) < 1e-6);
  const emptyNorm = Math.sqrt(vEmpty.reduce((acc, x) => acc + x * x, 0));
  assert.ok(Math.abs(emptyNorm - 1) < 1e-6);

  const dotSame = v1.reduce((acc, x, i) => acc + x * v2[i], 0);
  const dotDiff = v1.reduce((acc, x, i) => acc + x * v3[i], 0);
  assert.ok(dotSame > dotDiff);

  // Offline degradation
  const offlineIdx = await indexExhibitsInPinecone(SAMPLE_EXHIBITS, {
    discover: () => ({
      provider: 'pinecone',
      status: CONNECTOR_STATUS.OFFLINE,
      gatewayBaseUrl: null,
      connectionPath: null,
      account: null,
      detail: 'offline',
    }),
  });
  assert.equal(offlineIdx.mode, 'local-fallback');
  assert.equal(offlineIdx.indexed, 0);

  // Connected upsert & query
  let capturedUpsert = null;
  let capturedQuery = null;
  const discover = () => ({
    match: 'connected',
    connector: { gateway_base_url: 'http://sprite.internal/v1/gateway/pinecone/pc_1' },
  });

  const exhibitsWithRawPatch = SAMPLE_EXHIBITS.map((ex) => ({
    ...ex,
    rawSecret: 'SHOULD_NEVER_BE_INDEXED_SECRET',
    patch: 'SHOULD_NEVER_BE_INDEXED_PATCH',
  }));

  const upserted = await indexExhibitsInPinecone(exhibitsWithRawPatch, {
    namespace: 'museo-test',
    discover,
    request: async (url, init) => {
      assert.equal(String(url), 'http://sprite.internal/v1/gateway/pinecone/pc_1/vectors/upsert');
      assert.equal(init.method, 'POST');
      capturedUpsert = JSON.parse(init.body);
      return jsonResponse({ upsertedCount: capturedUpsert.vectors.length });
    },
  });
  assert.equal(upserted.mode, 'pinecone');
  assert.equal(upserted.indexed, SAMPLE_EXHIBITS.length);
  assert.equal(JSON.stringify(capturedUpsert).includes('SHOULD_NEVER_BE_INDEXED'), false);

  const queried = await searchPinecone('hotfix nocturno', {
    topK: 3,
    wing: 'madrugada-panico',
    namespace: 'museo-test',
    discover,
    request: async (url, init) => {
      assert.equal(String(url), 'http://sprite.internal/v1/gateway/pinecone/pc_1/query');
      capturedQuery = JSON.parse(init.body);
      return jsonResponse({
        matches: [{ id: SAMPLE_EXHIBITS[3].id, score: 0.91, metadata: { wing: 'madrugada-panico' } }],
      });
    },
  });
  assert.equal(queried.mode, 'pinecone');
  assert.deepEqual(capturedQuery.filter, { wing: { $eq: 'madrugada-panico' } });
  assert.equal(queried.matches[0].id, SAMPLE_EXHIBITS[3].id);
});

test('archiveDossierToBox computes reproducible SHA-256, uploads multipart/form-data when connected, and falls back offline', async () => {
  const dossierA = { b: 2, a: 1, exhibits: [{ id: 'x', rawSecret: 'LEAK_ME_NOT' }] };
  const dossierB = { a: 1, exhibits: [{ id: 'x' }], b: 2 };

  const offlineA = await archiveDossierToBox(dossierA, {
    filename: 'ronda-01.json',
    discover: () => ({
      provider: 'box',
      status: CONNECTOR_STATUS.OFFLINE,
      gatewayBaseUrl: null,
      connectionPath: null,
      account: null,
      detail: 'offline',
    }),
  });
  const offlineB = await archiveDossierToBox(dossierB, {
    filename: 'ronda-01.json',
    discover: () => ({
      provider: 'box',
      status: CONNECTOR_STATUS.OFFLINE,
      gatewayBaseUrl: null,
      connectionPath: null,
      account: null,
      detail: 'offline',
    }),
  });
  assert.equal(offlineA.archived, false);
  assert.equal(offlineA.mode, 'local-trail');
  assert.equal(offlineA.sha256, offlineB.sha256);
  assert.match(offlineA.sha256, /^[a-f0-9]{64}$/);

  let capturedBody = '';
  let capturedContentType = '';
  const online = await archiveDossierToBox(dossierA, {
    folderId: '42',
    filename: 'ronda-02.json',
    discover: () => ({
      match: 'connected',
      connector: { gateway_base_url: 'http://sprite.internal/v1/gateway/box/bx_1' },
    }),
    request: async (url, init) => {
      assert.equal(String(url), 'http://sprite.internal/v1/gateway/box/bx_1/upload/files/content');
      assert.equal(init.method, 'POST');
      capturedContentType = init.headers['content-type'];
      capturedBody = Buffer.from(init.body).toString('utf8');
      return jsonResponse({ entries: [{ id: '999888777', name: 'ronda-02.json' }] }, { status: 201 });
    },
  });

  assert.equal(online.archived, true);
  assert.equal(online.fileId, '999888777');
  assert.equal(online.sha256, offlineA.sha256);
  assert.match(capturedContentType, /^multipart\/form-data; boundary=/);
  assert.ok(capturedBody.includes('name="attributes"'));
  assert.ok(capturedBody.includes('"name":"ronda-02.json"'));
  assert.ok(capturedBody.includes('"parent":{"id":"42"}'));
  assert.ok(capturedBody.includes('name="file"; filename="ronda-02.json"'));
  assert.equal(capturedBody.includes('LEAK_ME_NOT'), false);
});

test('search engine normalizes Spanish accents, expands synonyms, filters accurately, and fuses Pinecone via RRF', async () => {
  assert.equal(normalizeQueryText('La Bóveda Censurada: ¡Pánico a las 3am!'), 'la boveda censurada panico a las 3am');

  const index = buildSearchIndex(SAMPLE_EXHIBITS);

  // Spanish synonym expansion checks
  const secretHit = searchLocalExhibits(index, { q: 'clave token env' });
  assert.equal(secretHit.results[0].exhibit.wing, 'boveda-censurada');

  const nightHit = searchLocalExhibits(index, { q: 'insomnio 3am' });
  assert.equal(nightHit.results[0].exhibit.wing, 'madrugada-panico');

  const monolithHit = searchLocalExhibits(index, { q: 'gigante monolito' });
  assert.equal(monolithHit.results[0].exhibit.wing, 'gran-commit-unico');

  const loopHit = searchLocalExhibits(index, { q: 'bucle arreglo' });
  assert.equal(loopHit.results[0].exhibit.wing, 'fix-eterno');

  const ghostHit = searchLocalExhibits(index, { q: 'copia backup' });
  assert.equal(ghostHit.results[0].exhibit.wing, 'archivo-inmortal');

  const revertHit = searchLocalExhibits(index, { q: 'borrado revert' });
  assert.equal(revertHit.results[0].exhibit.wing, 'borrar-y-pegar');

  // Filtering by wing, severity, repo, hour
  const hourFiltered = searchLocalExhibits(index, { hour: 3, repo: 'demo-app', severity: 'alta' });
  assert.equal(hourFiltered.results.length, 1);
  assert.equal(hourFiltered.results[0].exhibit.id, SAMPLE_EXHIBITS[3].id);

  // Hybrid RRF merges Pinecone hits with local hits
  const hybridOnline = await hybridSearchExhibits(
    index,
    { q: 'produccion', limit: 4 },
    {
      discover: () => ({
        match: 'connected',
        connector: { gateway_base_url: 'http://sprite.internal/v1/gateway/pinecone' },
      }),
      request: async () =>
        jsonResponse({
          matches: [
            { id: SAMPLE_EXHIBITS[5].id, score: 0.95 },
            { id: SAMPLE_EXHIBITS[3].id, score: 0.89 },
          ],
        }),
    },
  );
  assert.equal(hybridOnline.mode, 'hybrid-pinecone');
  assert.ok(hybridOnline.results.some((r) => r.id === SAMPLE_EXHIBITS[5].id));
  assert.ok(hybridOnline.results.some((r) => r.id === SAMPLE_EXHIBITS[3].id));

  // Hybrid falls back cleanly when Pinecone is offline
  const hybridOffline = await hybridSearchExhibits(
    index,
    { q: 'secreto', limit: 3 },
    {
      discover: () => ({
        provider: 'pinecone',
        status: CONNECTOR_STATUS.OFFLINE,
        gatewayBaseUrl: null,
        connectionPath: null,
        account: null,
        detail: 'offline',
      }),
    },
  );
  assert.equal(hybridOffline.mode, 'local-fallback');
  assert.equal(hybridOffline.results[0].exhibit.wing, 'boveda-censurada');

  // SHA prefix lookup and empty query severity ordering
  const shaHit = searchLocalExhibits(index, { q: '4444' });
  assert.equal(shaHit.results[0].id, SAMPLE_EXHIBITS[3].id);

  const emptyOrder = searchLocalExhibits(index, {});
  assert.equal(emptyOrder.results[0].exhibit.severity, 'critica');
});

test('hardening edge cases: encoded traversal, Headers auth block, GitHub explicit repo & UTF-8 patch cap, Box header sanitization', async () => {
  const gw = validateGatewayUrl('github', 'http://sprite.internal/v1/gateway/github/conn_1');
  assert.throws(() => buildGatewayUrl(gw, '/%2e%2e/box/files'), /traversal|invalid/i);

  await assert.rejects(
    () =>
      gatewayRequest(
        'http://sprite.internal/v1/gateway/github/%2e%2e/box',
        { method: 'GET' },
        async () => jsonResponse({}),
      ),
    /sprite\.internal|gateway/i,
  );

  await assert.rejects(
    () =>
      gatewayRequest(
        'http://sprite.internal/v1/gateway/github/user',
        { method: 'GET', headers: new Headers({ authorization: 'Bearer leaked' }) },
        async () => jsonResponse({}),
      ),
    /authorization/i,
  );

  // discoverSpriteConnector non-connected states never leak raw error text
  for (const [match, expected] of [
    ['available', CONNECTOR_STATUS.AVAILABLE],
    ['restricted', CONNECTOR_STATUS.RESTRICTED],
    ['not_found', CONNECTOR_STATUS.NOT_FOUND],
  ]) {
    const res = discoverSpriteConnector('box', {
      execFileSync: () => JSON.stringify({ match }),
    });
    assert.equal(res.status, expected);
    assert.equal(res.gatewayBaseUrl, null);
  }

  const errRes = discoverSpriteConnector('box', {
    execFileSync: () => {
      throw new Error('SECRET_TOKEN_IN_STDERR');
    },
  });
  assert.equal(errRes.status, CONNECTOR_STATUS.ERROR);
  assert.equal(JSON.stringify(errRes).includes('SECRET_TOKEN_IN_STDERR'), false);

  // GitHub explicit repo: rejects org-owned repo, accepts personal public repo, preserves UTF-8 on 12 KiB cap
  const sha = 'b'.repeat(40);
  const utf8Patch = '+' + 'ñáéíóú'.repeat(3000);
  const discoverGh = () => ({
    match: 'connected',
    connector: { gateway_base_url: 'http://sprite.internal/v1/gateway/github' },
  });

  await assert.rejects(
    () =>
      scanGitHubViaSprite(
        { repo: 'curador/org-repo' },
        {
          discover: discoverGh,
          request: async (url) => {
            const href = String(url);
            if (href.endsWith('/user')) return jsonResponse({ login: 'curador' });
            return jsonResponse({
              full_name: 'curador/org-repo',
              private: false,
              fork: false,
              archived: false,
              visibility: 'public',
              owner: { login: 'curador', type: 'Organization' },
            });
          },
        },
      ),
    /public, owned/i,
  );

  const explicitOk = await scanGitHubViaSprite(
    { repo: 'curador/personal-repo', includePatch: true },
    {
      discover: discoverGh,
      request: async (url) => {
        const href = String(url);
        if (href.endsWith('/user')) return jsonResponse({ login: 'curador' });
        if (href.endsWith('/repos/curador/personal-repo')) {
          return jsonResponse({
            full_name: 'curador/personal-repo',
            private: false,
            fork: false,
            archived: false,
            visibility: 'public',
            default_branch: 'main',
            owner: { login: 'curador', type: 'User' },
          });
        }
        if (href.includes('/commits?')) return jsonResponse([{ sha }]);
        return jsonResponse({
          sha,
          commit: { message: 'fix utf8', author: { name: 'Curador', date: '2026-12-01T02:15:00-03:00' } },
          files: [{ filename: 'README.md', status: 'modified', additions: 1, deletions: 0, patch: utf8Patch }],
        });
      },
    },
  );
  const truncatedPatch = explicitOk.repos[0].commits[0].files[0].patch;
  assert.ok(Buffer.byteLength(truncatedPatch, 'utf8') <= 12 * 1024);
  assert.equal(truncatedPatch.includes('\uFFFD'), false);

  // Box upload failure degrades gracefully and sanitizes injected filename chars
  const boxFail = await archiveDossierToBox(
    { round: 1 },
    {
      filename: 'ronda"\r\nX-Injected: yes.json',
      discover: () => ({
        match: 'connected',
        connector: { gateway_base_url: 'http://sprite.internal/v1/gateway/box' },
      }),
      request: async () => new Response('fail', { status: 503 }),
    },
  );
  assert.equal(boxFail.archived, false);
  assert.equal(boxFail.mode, 'local-trail');
  assert.equal(boxFail.filename.includes('\r'), false);
  assert.equal(boxFail.filename.includes('"'), false);
  assert.match(boxFail.sha256, /^[a-f0-9]{64}$/);
});

test('Box cross-night memory: loadMemoryFromBox & saveMemoryToBox handle offline, empty, load, new upload, and versioned upload', async () => {
  // 1. Offline fallback
  const offlineDiscover = () => ({
    provider: 'box',
    status: CONNECTOR_STATUS.OFFLINE,
    gatewayBaseUrl: null,
    connectionPath: null,
    account: null,
    detail: 'offline',
  });

  const loadedOffline = await loadMemoryFromBox({ discover: offlineDiscover });
  assert.equal(loadedOffline.loaded, false);
  assert.equal(loadedOffline.mode, 'local-fallback');
  assert.equal(loadedOffline.fileId, null);
  assert.equal(loadedOffline.memory, null);

  const savedOffline = await saveMemoryToBox({ version: 1, rounds: [], rawSecret: 'NEVER' }, { discover: offlineDiscover });
  assert.equal(savedOffline.archived, false);
  assert.equal(savedOffline.mode, 'local-trail');
  assert.equal(savedOffline.versioned, false);
  assert.match(savedOffline.sha256, /^[a-f0-9]{64}$/);

  // 2. Online: empty folder -> box-empty
  const onlineDiscover = () => ({
    match: 'connected',
    connector: { gateway_base_url: 'http://sprite.internal/v1/gateway/box/bx_mem' },
  });

  const loadedEmpty = await loadMemoryFromBox({
    folderId: '0',
    discover: onlineDiscover,
    request: async (url, init) => {
      assert.equal(init.method, 'GET');
      assert.equal(
        String(url),
        'http://sprite.internal/v1/gateway/box/bx_mem/2.0/folders/0/items?fields=id%2Cname%2Ctype%2Cmodified_at&limit=1000',
      );
      return jsonResponse({ entries: [{ id: '101', name: 'other.json', type: 'file' }] });
    },
  });
  assert.equal(loadedEmpty.loaded, false);
  assert.equal(loadedEmpty.mode, 'box-empty');
  assert.equal(loadedEmpty.fileId, null);

  // 3. Online: finds coal-commits-memory.json and downloads content
  const storedMemory = { version: 1, owner: 'northpole', rounds: [{ roundId: 'round-001', roundNumber: 1 }], exhibitsById: {} };
  const loadedOnline = await loadMemoryFromBox({
    folderId: '0',
    discover: onlineDiscover,
    request: async (url) => {
      const href = String(url);
      if (href.includes('/2.0/folders/0/items')) {
        return jsonResponse({
          entries: [{ id: '555444', name: 'coal-commits-memory.json', type: 'file' }],
        });
      }
      if (href.endsWith('/2.0/files/555444/content')) {
        return jsonResponse(storedMemory);
      }
      throw new Error(`Unexpected Box URL: ${href}`);
    },
  });
  assert.equal(loadedOnline.loaded, true);
  assert.equal(loadedOnline.mode, 'box');
  assert.equal(loadedOnline.fileId, '555444');
  assert.deepEqual(loadedOnline.memory, storedMemory);

  // 4. saveMemoryToBox without existingFileId -> POST /upload/files/content
  let newUploadUrl = '';
  let newUploadBody = '';
  const savedNew = await saveMemoryToBox(
    { ...storedMemory, rawSecret: 'SHOULD_BE_STRIPPED' },
    {
      folderId: '12',
      discover: onlineDiscover,
      request: async (url, init) => {
        newUploadUrl = String(url);
        newUploadBody = Buffer.from(init.body).toString('utf8');
        return jsonResponse({ entries: [{ id: '555444', name: 'coal-commits-memory.json' }] }, { status: 201 });
      },
    },
  );
  assert.equal(savedNew.archived, true);
  assert.equal(savedNew.mode, 'box');
  assert.equal(savedNew.versioned, false);
  assert.equal(savedNew.fileId, '555444');
  assert.equal(newUploadUrl, 'http://sprite.internal/v1/gateway/box/bx_mem/upload/files/content');
  assert.equal(newUploadBody.includes('SHOULD_BE_STRIPPED'), false);

  // 5. saveMemoryToBox WITH existingFileId -> POST /upload/files/{existingFileId}/content (versioned!)
  let versionedUrl = '';
  const savedVersion = await saveMemoryToBox(storedMemory, {
    folderId: '12',
    existingFileId: '555444',
    discover: onlineDiscover,
    request: async (url, init) => {
      assert.equal(init.method, 'POST');
      versionedUrl = String(url);
      return jsonResponse({ entries: [{ id: '555444', name: 'coal-commits-memory.json' }] }, { status: 201 });
    },
  });
  assert.equal(savedVersion.archived, true);
  assert.equal(savedVersion.mode, 'box');
  assert.equal(savedVersion.versioned, true);
  assert.equal(savedVersion.fileId, '555444');
  assert.equal(versionedUrl, 'http://sprite.internal/v1/gateway/box/bx_mem/upload/files/555444/content');
  assert.equal(typeof proposeDraftPrViaSprite, 'function');
});

test('Box uploads: a 409 name conflict becomes a new version of the existing file', async () => {
  const discover = () => ({
    match: 'connected',
    connector: { gateway_base_url: 'http://sprite.internal/v1/gateway/box/bx_409' },
  });
  const base = 'http://sprite.internal/v1/gateway/box/bx_409';

  // 1. Box names the conflicting file in the error body
  const calls = [];
  const reported = await archiveDossierToBox({ roundNumber: 1 }, {
    filename: 'coal-commits-round-001.json',
    discover,
    request: async (url, init) => {
      calls.push(`${init.method} ${String(url).slice(base.length)}`);
      if (String(url).endsWith('/upload/files/content')) {
        return jsonResponse(
          { status: 409, code: 'item_name_in_use', context_info: { conflicts: { type: 'file', id: '9001' } } },
          { status: 409 },
        );
      }
      return jsonResponse({ entries: [{ id: '9001' }] }, { status: 201 });
    },
  });
  assert.deepEqual(calls, ['POST /upload/files/content', 'POST /upload/files/9001/content']);
  assert.equal(reported.archived, true);
  assert.equal(reported.mode, 'box');
  assert.equal(reported.fileId, '9001');
  assert.equal(reported.versioned, true);

  // 2. The body says nothing useful: find the file by name instead
  const lookups = [];
  const found = await saveMemoryToBox({ version: 1 }, {
    discover,
    request: async (url, init) => {
      lookups.push(`${init.method} ${String(url).slice(base.length).split('?')[0]}`);
      if (String(url).endsWith('/upload/files/content')) return jsonResponse({}, { status: 409 });
      if (init.method === 'GET') {
        return jsonResponse({ entries: [{ id: '77', type: 'file', name: 'coal-commits-memory.json' }] });
      }
      return jsonResponse({ entries: [{ id: '77' }] }, { status: 201 });
    },
  });
  assert.deepEqual(lookups, [
    'POST /upload/files/content',
    'GET /2.0/folders/0/items',
    'POST /upload/files/77/content',
  ]);
  assert.equal(found.archived, true);
  assert.equal(found.fileId, '77');

  // 3. Any other failure keeps the local trail and does not retry
  let attempts = 0;
  const denied = await archiveDossierToBox({ roundNumber: 1 }, {
    discover,
    request: async () => {
      attempts += 1;
      return jsonResponse({}, { status: 403 });
    },
  });
  assert.equal(attempts, 1);
  assert.equal(denied.archived, false);
  assert.equal(denied.mode, 'local-trail');
});
