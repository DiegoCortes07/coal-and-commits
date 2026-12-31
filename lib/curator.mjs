import { createHash } from 'node:crypto';
import {
  CONNECTOR_STATUS,
  MUSEUM_VERSION,
  WINGS,
  computeMuseumStats,
  parseLocalClock,
} from './schema.mjs';
import { curateMuseumExhibits, extractPrivateVaultRecords } from './detectors.mjs';
import { assertNoRawSecrets } from './redact.mjs';
import { inspectLocalRepo } from './git-local.mjs';
import { buildDemoRepositories } from './demo.mjs';
import {
  applyNightlyRound,
  bindVaultKey,
  loadCuratorState,
  loadVaultKey,
  normalizeCuratorState,
  saveCuratorState,
  savePrivateVaultRecords,
} from './rounds.mjs';
import {
  applySafeFixDraftPr,
  isRepoAuthorizedForPr,
  planSafeFixForExhibit,
} from './fixer.mjs';
import {
  archiveDossierToBox,
  loadMemoryFromBox,
  saveMemoryToBox,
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

/**
 * Connector details as the public may see them: which provider and its status, without the
 * private connection ID in the gateway path or the account behind a storage service.
 */
function toPublicConnector(connector) {
  const connected = connector?.status === CONNECTOR_STATUS.CONNECTED;
  return {
    ...connector,
    gatewayBaseUrl: connected ? `http://sprite.internal/v1/gateway/${connector.provider}/…` : null,
    connectionPath: null,
    account: connector?.provider === 'github' ? connector.account : null,
  };
}

function toPublicRound(round) {
  if (!round?.boxArchive) return round;
  return { ...round, boxArchive: { ...round.boxArchive, fileId: null } };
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
    museum: 'Coal & Commits',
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

function toPublicFixProposal(plan, overrides = {}) {
  return {
    status: overrides.status || plan.status || 'plan-ready',
    isDemoPreview: Boolean(overrides.isDemoPreview),
    branch: overrides.branch || plan.branch,
    title: overrides.title || plan.title,
    summary: overrides.summary || plan.summary,
    filesChanged: overrides.filesChanged || plan.filesChanged || [],
    diffPreview: overrides.diffPreview ?? plan.diffPreview,
    prNumber: overrides.prNumber ?? null,
    prUrl: overrides.prUrl ?? null,
    ...(overrides.createdAt ? { createdAt: overrides.createdAt } : {}),
  };
}

function selectTopDraftPrCandidate(exhibits, allowPrRepos) {
  const authorized = exhibits.filter((ex) =>
    isRepoAuthorizedForPr(ex?.evidence?.repo, allowPrRepos),
  );
  if (authorized.length === 0) return null;

  const wingPriority = {
    'archivo-inmortal': 3,
    'boveda-censurada': 2,
  };

  return [...authorized].sort((a, b) => {
    const newDiff = Number(Boolean(b.isNewThisRound)) - Number(Boolean(a.isNewThisRound));
    if (newDiff !== 0) return newDiff;
    const wingDiff = (wingPriority[b.wing] || 1) - (wingPriority[a.wing] || 1);
    if (wingDiff !== 0) return wingDiff;
    return (b.shameScore || 0) - (a.shameScore || 0);
  })[0];
}

function assertZeroVaultRealShas(serializedReport, privateVaultRecords) {
  for (const rec of privateVaultRecords) {
    if (typeof rec?.realSha === 'string' && /^[a-f0-9]{40}$/i.test(rec.realSha)) {
      if (serializedReport.includes(rec.realSha)) {
        throw new Error(
          'Zero-Link Vault invariant violated: real 40-char Vault commit SHA appeared in public MuseumReport.',
        );
      }
    }
  }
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
  boxMemory,
  pineconeSync,
  overnightDispatch,
  warnings,
  timeZone,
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
  const openedLivePr = Boolean(
    overnightDispatch?.draftPrOpened && !overnightDispatch.draftPrOpened.isDemoPreview,
  );

  const provenance = {
    zeroTokensOnDisk: true,
    // Local and demo commits keep their author's own offset; only GitHub's UTC dates are moved.
    commitHoursTimeZone: source === 'github' ? timeZone || 'UTC' : null,
    gatewayHost: 'http://sprite.internal/v1/gateway/*',
    readOnlyGitHub: !openedLivePr,
    secretsRedactedBeforePersist: stats.redactedSecretsCount,
    searchMode: pineconeConnected ? 'pinecone-hybrid' : 'local-hybrid',
    audioMode: audioConnected && stats.audioGeneratedCount > 0 ? 'deepgram' : 'webspeech-transcript',
    archiveMode: boxConnected && boxArchive?.archived ? 'box' : 'local-trail',
    boxArchive: boxArchive
      ? {
          archived: Boolean(boxArchive.archived),
          filename: boxArchive.filename,
          sha256: boxArchive.sha256,
          archivedAt: boxArchive.archivedAt,
        }
      : null,
    boxMemory: boxMemory
      ? {
          memorySource: overnightDispatch?.memorySource || 'fresh',
          archived: Boolean(boxMemory.archived),
          versioned: Boolean(boxMemory.versioned),
          filename: boxMemory.filename || 'coal-commits-memory.json',
          sha256: boxMemory.sha256 || null,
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
    title: 'Coal & Commits',
    subtitle: "Santa's Archive of Questionable Git History",
    source,
    generatedAt,
    owner,
    receiptSha256: '',
    wings: WINGS,
    stats,
    connectors: Object.fromEntries(
      Object.entries(connectors).map(([name, connector]) => [name, toPublicConnector(connector)]),
    ),
    provenance,
    overnightDispatch,
    repos,
    rounds: rounds.map(toPublicRound),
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
    deepgramModel = 'aura-2-thalia-en',
    pineconeNamespace = 'museo-horrores',
    boxFolderId = '0',
    allowPrRepos = [],
    proposePr = false,
    usePartnerConnectors = mode === 'scan',
    timeZone = null,
    now = new Date(),
  } = {},
  transport = {},
) {
  const generatedAt = now instanceof Date ? now.toISOString() : new Date().toISOString();
  const warnings = [];
  const connectors = {
    github: makeOfflineConnector('github', 'Local/demo mode without Sprites 2 connection.'),
    deepgram: makeOfflineConnector('deepgram', 'Audioguides in browser mode (Web Speech + transcript).'),
    pinecone: makeOfflineConnector('pinecone', 'Local hybrid BM25 + bilingual synonym search.'),
    box: makeOfflineConnector('box', 'Curatorial trail archived locally at archive/trail.json.'),
  };

  // Demo data is synthetic and must stay reproducible, so it seals with a fixed key.
  const vaultKey = mode === 'demo' ? 'coal-commits-demo' : loadVaultKey(stateDir);
  let state = bindVaultKey(loadCuratorState(stateDir), vaultKey);
  const hadLocalRounds = state.rounds.length > 0;
  let memorySource = hadLocalRounds ? 'local-state' : 'fresh';
  let owner = state.owner || 'curator';
  let source = mode === 'scan' ? 'github' : mode;
  let exhibits = [];
  let repos = [];
  let latestBoxArchive = null;
  let latestBoxMemory = null;
  let latestPineconeSync = null;
  let overnightDispatch = null;
  let privateVaultRecords = [];
  let demoSyntheticSecrets = [];

  if (mode === 'demo') {
    const demo = buildDemoRepositories();
    owner = demo.owner;
    demoSyntheticSecrets = demo.syntheticDemoSecrets || [];
    privateVaultRecords = extractPrivateVaultRecords(demo.allRepos, { vaultKey });

    const round1Repos = attachHourlyCounts(demo.round1Repos);
    const round2Repos = attachHourlyCounts(demo.round2Repos);

    const r1Exhibits = curateMuseumExhibits(round1Repos, { maxExhibits, vaultKey });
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
      note: 'Round #1 (reproducible demo): forensic audit of northpole-dev/checkout-legacy with secrets redacted at ingestion.',
    });
    state = round1.state;
    const round1Ids = new Set(Object.keys(state.exhibitsById));
    if (stateDir) saveCuratorState(stateDir, state, round1.roundRecord);

    const r2Exhibits = curateMuseumExhibits(round2Repos, { maxExhibits, vaultKey });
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
      maxOnDisplay: maxExhibits,
      note: 'Round #2 (reproducible demo): added northpole-dev/holiday-landing, completing the Coal & Commits gallery.',
    });
    state = round2.state;
    repos = round2.repos;
    latestBoxArchive = r2Archive;

    const r2NewIdSet = new Set(r2Exhibits.map((ex) => ex.id));
    exhibits = round2.exhibits.map((ex) => ({
      ...ex,
      isNewThisRound: !round1Ids.has(ex.id) || r2NewIdSet.has(ex.id),
    }));

    // Attach demo-preview fixProposal to the newest Round 2 archivo-inmortal exhibit
    let demoDraftPrOpened = null;
    const ghostTarget = exhibits.find(
      (ex) => ex.wing === 'archivo-inmortal' && ex.isNewThisRound,
    );
    if (ghostTarget) {
      const plan = planSafeFixForExhibit(ghostTarget, { referencedPaths: [] });
      const previewBranch = 'coal-commits/night-fix-ghost-files';
      ghostTarget.fixProposal = toPublicFixProposal(plan, {
        status: 'demo-preview',
        isDemoPreview: true,
        branch: previewBranch,
      });
      demoDraftPrOpened = {
        repo: ghostTarget.evidence.repo,
        branch: previewBranch,
        prNumber: null,
        prUrl: null,
        title: plan.title,
        isDemoPreview: true,
      };
    }

    // Sync enriched exhibits into state before persisting
    for (const ex of exhibits) {
      state.exhibitsById[ex.id] = ex;
    }

    if (stateDir) {
      saveCuratorState(stateDir, state, round2.roundRecord);
      savePrivateVaultRecords(stateDir, privateVaultRecords, generatedAt, {
        vaultKeyId: state.vaultKeyId,
      });
    }

    overnightDispatch = {
      wokeAt: generatedAt,
      memorySource,
      reposAudited: round2Repos.length,
      newGiftsCount: round2.roundRecord.newExhibits,
      draftPrOpened: demoDraftPrOpened,
      headline: demoDraftPrOpened
        ? `Overnight demo round unwrapped ${round2.roundRecord.newExhibits} new gift(s) and staged Draft PR preview on ${demoDraftPrOpened.branch}.`
        : `Overnight demo round unwrapped ${round2.roundRecord.newExhibits} new gift(s) across ${round2Repos.length} repo(s).`,
      steps: [
        `Hydrated gallery state (${memorySource}) and replayed Round #1 + Round #2.`,
        `Sealed ${privateVaultRecords.length} Vault record(s) with opaque VAULT-SEAL IDs (zero clickable secret links).`,
        demoDraftPrOpened
          ? `Prepared safe-fix Draft PR preview on ${demoDraftPrOpened.branch} for ${demoDraftPrOpened.repo}.`
          : 'Generated local safe-fix diffs for newly catalogued exhibits.',
      ],
    };

    // Zero-leak safety assertion on demo synthetic secrets
    assertNoRawSecrets(JSON.stringify(exhibits), demoSyntheticSecrets);
  } else {
    let rawRepos = [];
    const connectorsUsed = [];
    let boxMemoryFileId = null;
    const dispatchSteps = [];

    if (usePartnerConnectors) {
      const boxMemLoad = await loadMemoryFromBox({
        folderId: boxFolderId,
        discover: transport.discover,
        request: transport.request,
      });
      if (boxMemLoad.connector?.status === CONNECTOR_STATUS.CONNECTED) {
        connectors.box = boxMemLoad.connector;
      }
      if (boxMemLoad.fileId) {
        boxMemoryFileId = boxMemLoad.fileId;
      }
      if (boxMemLoad.loaded && boxMemLoad.memory) {
        const hydrated = bindVaultKey(normalizeCuratorState(boxMemLoad.memory), vaultKey);
        if (state.rounds.length === 0 || hydrated.rounds.length > state.rounds.length) {
          state = hydrated;
          memorySource = 'box';
          dispatchSteps.push(
            `Hydrated ${state.rounds.length} prior round(s) from Box cross-night memory.`,
          );
        }
      }
    }
    if (dispatchSteps.length === 0) {
      dispatchSteps.push(
        memorySource === 'local-state'
          ? `Loaded ${state.rounds.length} prior round(s) from local state directory.`
          : 'Started fresh nightly curator memory with 0 prior rounds.',
      );
    }

    const priorExhibitIds = new Set(Object.keys(state.exhibitsById || {}));

    if (mode === 'local') {
      if (!Array.isArray(roots) || roots.length === 0) {
        throw new Error('Please specify at least one local Git repository path.');
      }
      rawRepos = roots.map((root) => inspectLocalRepo(root, { maxCommits }));
      owner = rawRepos[0]?.commits?.[0]?.author || 'local';
      connectorsUsed.push('local-git');
    } else if (mode === 'scan') {
      const scanResult = await scanGitHubViaSprite(
        { repo, maxRepos, maxCommitsPerRepo: maxCommits, includePatch: true, timeZone },
        { discover: transport.discover, request: transport.request },
      );
      owner = scanResult.login;
      connectors.github = scanResult.connector;
      connectorsUsed.push('github');
      warnings.push(...(scanResult.warnings || []));
      rawRepos = scanResult.repos;
    } else {
      throw new Error(`Unsupported curation mode: ${mode}`);
    }

    const reposWithClock = attachHourlyCounts(rawRepos);
    privateVaultRecords = extractPrivateVaultRecords(reposWithClock, { vaultKey });
    let curatedNew = curateMuseumExhibits(reposWithClock, { maxExhibits, vaultKey });
    dispatchSteps.push(
      `Audited ${reposWithClock.length} repository(ies); detected ${curatedNew.length} exhibit(s), ${curatedNew.filter((ex) => ex.wing === 'boveda-censurada').length} of them in the Vault.`,
    );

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
      maxOnDisplay: maxExhibits,
    });

    // Mark isNewThisRound & attach safe-fix plans
    const plansByExhibitId = new Map();
    const enrichedExhibits = provisionalRound.exhibits.map((ex) => {
      const isNewThisRound = !priorExhibitIds.has(ex.id);
      const plan = planSafeFixForExhibit(ex);
      plansByExhibitId.set(ex.id, plan);
      return {
        ...ex,
        isNewThisRound,
        fixProposal: ex.fixProposal?.status === 'draft-pr-open'
          ? ex.fixProposal
          : toPublicFixProposal(plan, { status: 'plan-ready', isDemoPreview: false }),
      };
    });

    // Autonomous Draft PR proposal (max 1 per nightly round, only in scan mode when explicitly authorized)
    let draftPrOpened = null;
    if (mode === 'scan' && proposePr && Array.isArray(allowPrRepos) && allowPrRepos.length > 0) {
      const candidate = selectTopDraftPrCandidate(enrichedExhibits, allowPrRepos);
      if (candidate) {
        const plan = plansByExhibitId.get(candidate.id);
        const targetRepo = candidate.evidence.repo;
        const targetDefaultBranch =
          provisionalRound.state.reposByName[targetRepo]?.defaultBranch || 'main';
        try {
          const prResult = await applySafeFixDraftPr(plan, {
            repo: targetRepo,
            allowlist: allowPrRepos,
            defaultBranch: targetDefaultBranch,
            discover: transport.discover,
            request: transport.request,
          });
          candidate.fixProposal = toPublicFixProposal(plan, {
            status: prResult.status,
            isDemoPreview: false,
            branch: prResult.branch,
            prNumber: prResult.prNumber,
            prUrl: prResult.prUrl,
            title: prResult.title,
            summary: prResult.summary,
            filesChanged: prResult.filesChanged,
            createdAt: prResult.createdAt,
          });
          draftPrOpened = {
            repo: targetRepo,
            branch: prResult.branch,
            prNumber: prResult.prNumber,
            prUrl: prResult.prUrl,
            title: prResult.title,
            isDemoPreview: false,
          };
          provisionalRound.roundRecord.draftPr = draftPrOpened;
          dispatchSteps.push(
            `Opened autonomous Draft PR #${prResult.prNumber ?? '?'} on ${targetRepo}@${prResult.branch}.`,
          );
        } catch (err) {
          warnings.push(`Draft PR skipped for ${targetRepo}: ${err.message}`);
          dispatchSteps.push(`Kept local safe-fix diff preview for ${targetRepo} (Draft PR skipped).`);
        }
      }
    }

    // Sync enriched exhibits back into state
    for (const ex of enrichedExhibits) {
      provisionalRound.state.exhibitsById[ex.id] = ex;
    }

    if (usePartnerConnectors) {
      // 2. Pinecone indexing
      const pcRes = await indexExhibitsInPinecone(enrichedExhibits, {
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
        exhibits: enrichedExhibits,
        connectorsUsed,
      });
      const boxRes = await archiveDossierToBox(dossier, {
        folderId: boxFolderId,
        filename: `coal-commits-round-${String(provisionalRound.roundRecord.roundNumber).padStart(3, '0')}.json`,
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
        exhibits: enrichedExhibits,
        connectorsUsed,
      });
      latestBoxArchive = await archiveDossierToBox(dossier, {
        folderId: boxFolderId,
        filename: `coal-commits-round-${String(provisionalRound.roundRecord.roundNumber).padStart(3, '0')}.json`,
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
    exhibits = enrichedExhibits;
    repos = provisionalRound.repos;

    // Defense-in-depth BEFORE external Box sync or disk persistence:
    // guarantee zero raw secrets AND zero real Vault SHAs in state/exhibits.
    const serializedState = JSON.stringify(state);
    assertNoRawSecrets(serializedState);
    assertZeroVaultRealShas(serializedState, privateVaultRecords);

    // 4. Bidirectional Box cross-night memory persistence (secret-free state snapshot)
    if (usePartnerConnectors) {
      const boxMemSave = await saveMemoryToBox(state, {
        folderId: boxFolderId,
        existingFileId: boxMemoryFileId,
        discover: transport.discover,
        request: transport.request,
      });
      latestBoxMemory = boxMemSave;
      if (boxMemSave.connector?.status === CONNECTOR_STATUS.CONNECTED) {
        connectors.box = boxMemSave.connector;
      }
      if (boxMemSave.archived) {
        connectorsUsed.push('box');
        provisionalRound.roundRecord.connectorsUsed = [...new Set(connectorsUsed)];
        dispatchSteps.push(
          boxMemSave.versioned
            ? 'Saved a new version of the cross-night memory in Box.'
            : 'Created the cross-night memory file in Box.',
        );
      }
      if (Array.isArray(boxMemSave.warnings)) warnings.push(...boxMemSave.warnings);
    }

    overnightDispatch = {
      wokeAt: generatedAt,
      memorySource,
      reposAudited: reposWithClock.length,
      newGiftsCount: provisionalRound.roundRecord.newExhibits,
      draftPrOpened,
      headline: draftPrOpened
        ? `Nightly round #${provisionalRound.roundRecord.roundNumber} audited ${reposWithClock.length} repo(s), unwrapped ${provisionalRound.roundRecord.newExhibits} new gift(s), and opened Draft PR #${draftPrOpened.prNumber ?? ''}.`
        : `Nightly round #${provisionalRound.roundRecord.roundNumber} audited ${reposWithClock.length} repo(s) and unwrapped ${provisionalRound.roundRecord.newExhibits} new gift(s).`,
      steps: dispatchSteps,
    };

    if (stateDir) {
      saveCuratorState(stateDir, state, provisionalRound.roundRecord);
      savePrivateVaultRecords(stateDir, privateVaultRecords, generatedAt, {
        vaultKeyId: state.vaultKeyId,
      });
    }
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
    boxMemory: latestBoxMemory,
    pineconeSync: latestPineconeSync,
    overnightDispatch,
    warnings,
    timeZone,
  });

  // Final public-bundle security gate: zero raw secrets AND zero real Vault 40-char SHAs anywhere in report!
  const serializedReport = JSON.stringify(report);
  assertNoRawSecrets(serializedReport, demoSyntheticSecrets);
  assertZeroVaultRealShas(serializedReport, privateVaultRecords);

  return { report, state };
}

/**
 * Probe all 4 Sprites 2 connectors (`github`, `deepgram`, `pinecone`, `box`) cleanly.
 */
export async function probeSpriteEnvironment(transport = {}) {
  return probeAllConnectors({ discover: transport.discover });
}
