import { createHash } from 'node:crypto';
import {
  CONNECTOR_STATUS,
  MUSEUM_VERSION,
  WINGS,
  computeMuseumStats,
  parseLocalClock,
} from './schema.mjs';
import { curateMuseumExhibits } from './detectors.mjs';
import { assertNoRawSecrets } from './redact.mjs';
import { inspectLocalRepo } from './git-local.mjs';
import { buildDemoRepositories } from './demo.mjs';
import { applyNightlyRound, loadCuratorState, saveCuratorState } from './rounds.mjs';
import {
  archiveDossierToBox,
  indexExhibitsInPinecone,
  probeAllConnectors,
  scanGitHubViaSprite,
  synthesizeAudioguides,
} from './connectors/index.mjs';

function computeHourlyCounts(commits = []) {
  const buckets = Array.from({ length: 24 }, () => 0);
  for (const commit of commits) {
    const clock = parseLocalClock(commit?.date);
    if (clock) buckets[clock.hour] += 1;
  }
  return buckets;
}

function attachHourlyCounts(repos) {
  return repos.map((r) => ({
    ...r,
    hourlyCounts: computeHourlyCounts(r.commits),
  }));
}

function makeOfflineConnector(provider, detail) {
  return {
    provider,
    status: CONNECTOR_STATUS.OFFLINE,
    gatewayBaseUrl: null,
    connectionPath: null,
    account: null,
    detail,
  };
}

function computeReceiptSha256(payload) {
  const canonical = JSON.stringify({
    version: payload.version,
    source: payload.source,
    owner: payload.owner,
    repos: payload.repos.map((r) => ({
      repo: r.repo,
      commitsInspected: r.commitsInspected,
      exhibitsFound: r.exhibitsFound,
    })),
    exhibits: payload.exhibits.map((e) => ({
      id: e.id,
      catalogNumber: e.catalogNumber,
      wing: e.wing,
      severity: e.severity,
      sha: e.evidence?.sha,
      repo: e.evidence?.repo,
    })),
    rounds: payload.rounds.map((r) => ({
      roundId: r.roundId,
      newExhibits: r.newExhibits,
      totalExhibitsAfter: r.totalExhibitsAfter,
    })),
  });
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

function buildDossierForArchive({ source, owner, roundNumber, repos, exhibits, connectorsUsed }) {
  return {
    museum: 'El Museo de los Horrores',
    version: MUSEUM_VERSION,
    roundNumber,
    source,
    owner,
    reposCount: repos.length,
    exhibitsCount: exhibits.length,
    connectorsUsed,
    exhibits: exhibits.map((e) => ({
      id: e.id,
      catalogNumber: e.catalogNumber,
      wing: e.wing,
      severity: e.severity,
      shameScore: e.shameScore,
      repo: e.evidence?.repo,
      sha: e.evidence?.sha,
      date: e.evidence?.date,
      redacted: Boolean(e.evidence?.redacted),
    })),
  };
}

/**
 * Assemble the final MuseumReport contract from state, connector results, and warnings.
 */
function buildMuseumReport({
  source,
  owner,
  generatedAt,
  exhibits,
  repos,
  rounds,
  hourlyAllCommits,
  connectors,
  boxArchive,
  pineconeSync,
  warnings,
}) {
  const baseStats = computeMuseumStats(exhibits, repos, rounds);
  const stats = {
    ...baseStats,
    hourlyAllCommits:
      Array.isArray(hourlyAllCommits) && hourlyAllCommits.length === 24
        ? hourlyAllCommits
        : baseStats.byHour,
  };

  const audioConnected = connectors.deepgram?.status === CONNECTOR_STATUS.CONNECTED;
  const pineconeConnected = connectors.pinecone?.status === CONNECTOR_STATUS.CONNECTED;
  const boxConnected = connectors.box?.status === CONNECTOR_STATUS.CONNECTED;

  const provenance = {
    zeroTokensOnDisk: true,
    gatewayHost: 'http://sprite.internal/v1/gateway/*',
    readOnlyGitHub: true,
    secretsRedactedBeforePersist: stats.redactedSecretsCount,
    searchMode: pineconeConnected ? 'pinecone-hybrid' : 'local-hybrid',
    audioMode: audioConnected && stats.audioGeneratedCount > 0 ? 'deepgram' : 'webspeech-transcript',
    archiveMode: boxConnected && boxArchive?.archived ? 'box' : 'local-trail',
    boxArchive: boxArchive
      ? {
          archived: Boolean(boxArchive.archived),
          fileId: boxArchive.fileId ?? null,
          filename: boxArchive.filename,
          sha256: boxArchive.sha256,
          archivedAt: boxArchive.archivedAt,
        }
      : null,
    pineconeSync: pineconeSync
      ? {
          synced: Number(pineconeSync.synced) || 0,
          namespace: pineconeSync.namespace || 'museo-horrores',
          mode: pineconeSync.mode || 'local-fallback',
        }
      : null,
  };

  const report = {
    version: MUSEUM_VERSION,
    title: 'El Museo de los Horrores',
    subtitle: 'Galería Personal de Arqueología Git',
    source,
    generatedAt,
    owner,
    receiptSha256: '',
    wings: WINGS,
    stats,
    connectors,
    provenance,
    repos,
    rounds,
    warnings: [...new Set(warnings.filter(Boolean))],
    exhibits,
  };

  report.receiptSha256 = computeReceiptSha256(report);
  return report;
}

/**
 * Run the full personal curator pipeline in one of three data modes:
 * - `demo`: Builds 2 reproducible local Git repos and replays 2 nightly curatorial rounds.
 * - `local`: Audits 1+ committed local Git checkouts (read-only).
 * - `scan`: Connects inside a Fly.io Sprite via `sprite-env` GitHub gateway (and optional Deepgram, Pinecone, Box).
 */
export async function curateMuseum(
  {
    mode = 'demo',
    roots = [],
    repo,
    maxRepos = 8,
    maxCommits = 40,
    maxExhibits = 48,
    stateDir = null,
    audioOutputDir = null,
    deepgramModel = 'aura-2-celeste-es',
    pineconeNamespace = 'museo-horrores',
    boxFolderId = '0',
    usePartnerConnectors = mode === 'scan',
    now = new Date(),
  } = {},
  transport = {},
) {
  const generatedAt = now instanceof Date ? now.toISOString() : new Date().toISOString();
  const warnings = [];
  const connectors = {
    github: makeOfflineConnector('github', 'Modo local/demo sin conexión a Sprites 2.'),
    deepgram: makeOfflineConnector('deepgram', 'Audioguías en modo navegador (Web Speech + guion).'),
    pinecone: makeOfflineConnector('pinecone', 'Búsqueda híbrida local BM25 + sinónimos en español.'),
    box: makeOfflineConnector('box', 'Rastro curatorial archivado localmente en archive/trail.json.'),
  };

  let state = loadCuratorState(stateDir);
  let owner = state.owner || 'curador';
  let source = mode === 'scan' ? 'github' : mode;
  let exhibits = [];
  let repos = [];
  let latestBoxArchive = null;
  let latestPineconeSync = null;

  if (mode === 'demo') {
    const demo = buildDemoRepositories();
    owner = demo.owner;
    const round1Repos = attachHourlyCounts(demo.round1Repos);
    const round2Repos = attachHourlyCounts(demo.round2Repos);

    const r1Exhibits = curateMuseumExhibits(round1Repos, { maxExhibits });
    const r1Dossier = buildDossierForArchive({
      source: 'demo',
      owner,
      roundNumber: state.rounds.length + 1,
      repos: round1Repos,
      exhibits: r1Exhibits,
      connectorsUsed: ['local-git-replay'],
    });
    const r1Archive = await archiveDossierToBox(r1Dossier, {
      folderId: boxFolderId,
      discover: () => ({ match: 'offline' }),
    });

    const round1 = applyNightlyRound(state, {
      source: 'demo',
      owner,
      repos: round1Repos,
      newExhibits: r1Exhibits,
      connectorsUsed: ['local-git-replay'],
      boxArchive: r1Archive,
      timestamp: '2026-12-29T03:15:00.000Z',
      note: 'Ronda inaugural (demo reproducible): auditoría forense de diego-dev/checkout-legacy con 4 vitrinas detectadas y secretos censurados en origen.',
    });
    state = round1.state;
    if (stateDir) saveCuratorState(stateDir, state, round1.roundRecord);

    const r2Exhibits = curateMuseumExhibits(round2Repos, { maxExhibits });
    const r2Dossier = buildDossierForArchive({
      source: 'demo',
      owner,
      roundNumber: state.rounds.length + 1,
      repos: round2Repos,
      exhibits: r2Exhibits,
      connectorsUsed: ['local-git-replay'],
    });
    const r2Archive = await archiveDossierToBox(r2Dossier, {
      folderId: boxFolderId,
      discover: () => ({ match: 'offline' }),
    });

    const round2 = applyNightlyRound(state, {
      source: 'demo',
      owner,
      repos: round2Repos,
      newExhibits: r2Exhibits,
      connectorsUsed: ['local-git-replay'],
      boxArchive: r2Archive,
      timestamp: generatedAt,
      note: 'Ronda nocturna #2 (demo reproducible): incorporación de diego-dev/landing-navidad completando las 6 vitrinas del museo.',
    });
    state = round2.state;
    exhibits = round2.exhibits;
    repos = round2.repos;
    latestBoxArchive = r2Archive;
    if (stateDir) saveCuratorState(stateDir, state, round2.roundRecord);

    // Zero-leak safety assertion on demo synthetic secrets
    assertNoRawSecrets(JSON.stringify(exhibits), demo.syntheticDemoSecrets);
  } else {
    let rawRepos = [];
    const connectorsUsed = [];

    if (mode === 'local') {
      if (!Array.isArray(roots) || roots.length === 0) {
        throw new Error('Debes indicar al menos un repositorio Git local.');
      }
      rawRepos = roots.map((root) => inspectLocalRepo(root, { maxCommits }));
      owner = rawRepos[0]?.commits?.[0]?.author || 'local';
      connectorsUsed.push('local-git');
    } else if (mode === 'scan') {
      const scanResult = await scanGitHubViaSprite(
        { repo, maxRepos, maxCommitsPerRepo: maxCommits, includePatch: true },
        { discover: transport.discover, request: transport.request },
      );
      owner = scanResult.login;
      connectors.github = scanResult.connector;
      connectorsUsed.push('github');
      warnings.push(...(scanResult.warnings || []));
      rawRepos = scanResult.repos;
    } else {
      throw new Error(`Modo de curaduría no soportado: ${mode}`);
    }

    const reposWithClock = attachHourlyCounts(rawRepos);
    let curatedNew = curateMuseumExhibits(reposWithClock, { maxExhibits });

    // Optional partner connectors (Deepgram, Pinecone, Box)
    if (usePartnerConnectors) {
      // 1. Deepgram audioguides
      const audioRes = await synthesizeAudioguides(curatedNew, audioOutputDir, {
        model: deepgramModel,
        discover: transport.discover,
        request: transport.request,
        writeFile: transport.writeFile,
      });
      connectors.deepgram = audioRes.connector;
      if (audioRes.connector?.status === CONNECTOR_STATUS.CONNECTED) {
        connectorsUsed.push('deepgram');
      }
      if (Array.isArray(audioRes.warnings)) warnings.push(...audioRes.warnings);
      if (Array.isArray(audioRes.results) && audioRes.results.length > 0) {
        const updatedMap = new Map(audioRes.results.map((r) => [r.id, r.exhibit]));
        curatedNew = curatedNew.map((ex) => updatedMap.get(ex.id) || ex);
      }
    }

    // Apply nightly round first so Pinecone/Box index the merged canonical catalog
    const provisionalRound = applyNightlyRound(state, {
      source,
      owner,
      repos: reposWithClock,
      newExhibits: curatedNew,
      connectorsUsed,
      timestamp: generatedAt,
    });

    if (usePartnerConnectors) {
      // 2. Pinecone indexing
      const pcRes = await indexExhibitsInPinecone(provisionalRound.exhibits, {
        namespace: pineconeNamespace,
        discover: transport.discover,
        request: transport.request,
      });
      connectors.pinecone = pcRes.connector;
      latestPineconeSync = {
        synced: pcRes.indexed ?? pcRes.synced ?? 0,
        namespace: pineconeNamespace,
        mode: pcRes.mode || (pcRes.connector?.status === CONNECTOR_STATUS.CONNECTED ? 'pinecone' : 'local-fallback'),
      };
      if (pcRes.connector?.status === CONNECTOR_STATUS.CONNECTED) {
        connectorsUsed.push('pinecone');
      }
      if (Array.isArray(pcRes.warnings)) warnings.push(...pcRes.warnings);

      // 3. Box dossier archival
      const dossier = buildDossierForArchive({
        source,
        owner,
        roundNumber: provisionalRound.roundRecord.roundNumber,
        repos: provisionalRound.repos,
        exhibits: provisionalRound.exhibits,
        connectorsUsed,
      });
      const boxRes = await archiveDossierToBox(dossier, {
        folderId: boxFolderId,
        filename: `museo-ronda-${String(provisionalRound.roundRecord.roundNumber).padStart(3, '0')}.json`,
        discover: transport.discover,
        request: transport.request,
      });
      connectors.box = boxRes.connector;
      latestBoxArchive = boxRes;
      if (boxRes.connector?.status === CONNECTOR_STATUS.CONNECTED && boxRes.archived) {
        connectorsUsed.push('box');
      }
      if (Array.isArray(boxRes.warnings)) warnings.push(...boxRes.warnings);
    } else {
      // Local trail SHA-256 even when partner connectors are disabled
      const dossier = buildDossierForArchive({
        source,
        owner,
        roundNumber: provisionalRound.roundRecord.roundNumber,
        repos: provisionalRound.repos,
        exhibits: provisionalRound.exhibits,
        connectorsUsed,
      });
      latestBoxArchive = await archiveDossierToBox(dossier, {
        folderId: boxFolderId,
        filename: `museo-ronda-${String(provisionalRound.roundRecord.roundNumber).padStart(3, '0')}.json`,
        discover: () => ({ match: 'offline' }),
      });
    }

    // Attach final connectorsUsed & boxArchive onto the round record before persisting
    provisionalRound.roundRecord.connectorsUsed = [...new Set(connectorsUsed)];
    if (latestBoxArchive) {
      provisionalRound.roundRecord.boxArchive = {
        archived: Boolean(latestBoxArchive.archived),
        fileId: latestBoxArchive.fileId ?? null,
        filename: latestBoxArchive.filename,
        sha256: latestBoxArchive.sha256,
      };
    }

    state = provisionalRound.state;
    exhibits = provisionalRound.exhibits;
    repos = provisionalRound.repos;
    // Defense-in-depth: confirm zero raw high-confidence secrets survived curation in local/scan modes
    assertNoRawSecrets(JSON.stringify(exhibits));
    if (stateDir) saveCuratorState(stateDir, state, provisionalRound.roundRecord);
  }

  const report = buildMuseumReport({
    source,
    owner,
    generatedAt,
    exhibits,
    repos,
    rounds: state.rounds,
    hourlyAllCommits: state.hourlyAllCommits,
    connectors,
    boxArchive: latestBoxArchive,
    pineconeSync: latestPineconeSync,
    warnings,
  });

  return { report, state };
}

/**
 * Probe all 4 Sprites 2 connectors (`github`, `deepgram`, `pinecone`, `box`) cleanly.
 */
export async function probeSpriteEnvironment(transport = {}) {
  return probeAllConnectors({ discover: transport.discover });
}
