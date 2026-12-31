import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SEVERITY_RANK } from './schema.mjs';
import { selectBalancedExhibits } from './detectors.mjs';

/**
 * 1: Vault exhibits carried repo, author, date and path, and hours were stored in UTC.
 * 2: Vault exhibits carry none of that, and hours follow the curator's time zone.
 */
const STATE_FORMAT = 2;
const VAULT_KEY_FILE = 'vault-key';
const HOUR_BASED_WINGS = new Set(['madrugada-panico', 'fin-de-semana']);

const STATE_FILE = 'museum-state.json';
const ROUNDS_LOG = 'rounds.jsonl';
const PRIVATE_VAULT_FILE = 'vault-private.json';

function defaultState() {
  return {
    version: 1,
    format: STATE_FORMAT,
    vaultKeyId: null,
    owner: 'curator',
    updatedAt: null,
    exhibitsById: {},
    reposByName: {},
    hourlyAllCommits: Array.from({ length: 24 }, () => 0),
    rounds: [],
  };
}

/**
 * Drop everything an older release catalogued with commit details in the Vault, so an upgraded
 * round can never carry those exhibits back into the public museum. The round log is kept and
 * the next round catalogues the same commits again under the current rules.
 */
function upgradeState(state) {
  if (state.format === STATE_FORMAT) return state;
  const exhibitsById = Object.fromEntries(
    Object.entries(state.exhibitsById).filter(
      ([, ex]) =>
        ex?.wing !== 'boveda-censurada' &&
        !HOUR_BASED_WINGS.has(ex?.wing) &&
        !JSON.stringify(ex).includes('SEAL-'),
    ),
  );
  return {
    ...state,
    format: STATE_FORMAT,
    vaultKeyId: null,
    exhibitsById,
    reposByName: {},
    hourlyAllCommits: Array.from({ length: 24 }, () => 0),
  };
}

/**
 * Load (or create) the private key that seals Vault exhibits. It lives beside the private vault
 * map with 0600 permissions and is never written to the bundle or to Box.
 */
export function loadVaultKey(stateDir) {
  if (!stateDir) return randomBytes(32).toString('hex');
  const file = join(stateDir, VAULT_KEY_FILE);
  if (existsSync(file)) {
    const saved = readFileSync(file, 'utf8').trim();
    if (/^[a-f0-9]{64}$/.test(saved)) return saved;
  }
  const key = randomBytes(32).toString('hex');
  mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  writeFileSync(file, `${key}\n`, { encoding: 'utf8', mode: 0o600 });
  return key;
}

/**
 * Tie the catalog to one sealing key. Seals made with another key (a Box memory restored on a
 * fresh Sprite, for example) would duplicate the same commits, so they are dropped and resealed.
 */
export function bindVaultKey(state, vaultKey) {
  const vaultKeyId = createHash('sha256').update(`key-id:${vaultKey}`).digest('hex').slice(0, 12);
  if (state.vaultKeyId === vaultKeyId) return state;
  return {
    ...state,
    vaultKeyId,
    exhibitsById: Object.fromEntries(
      Object.entries(state.exhibitsById).filter(([, ex]) => ex?.wing !== 'boveda-censurada'),
    ),
  };
}

/**
 * Normalize a loaded curator state object (from local stateDir or Box memory).
 */
export function normalizeCuratorState(parsed) {
  if (!parsed || typeof parsed !== 'object') return defaultState();
  return upgradeState({
    ...defaultState(),
    ...parsed,
    format: Number(parsed.format) || 1,
    exhibitsById:
      parsed?.exhibitsById && typeof parsed.exhibitsById === 'object' ? parsed.exhibitsById : {},
    reposByName:
      parsed?.reposByName && typeof parsed.reposByName === 'object' ? parsed.reposByName : {},
    hourlyAllCommits:
      Array.isArray(parsed?.hourlyAllCommits) && parsed.hourlyAllCommits.length === 24
        ? parsed.hourlyAllCommits.map((n) => Number(n) || 0)
        : Array.from({ length: 24 }, () => 0),
    rounds: Array.isArray(parsed?.rounds) ? parsed.rounds : [],
  });
}

/**
 * Load persistent curator state from a state directory (for incremental nightly rounds).
 */
export function loadCuratorState(stateDir) {
  if (!stateDir) return defaultState();
  const file = join(stateDir, STATE_FILE);
  if (!existsSync(file)) return defaultState();
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    return normalizeCuratorState(parsed);
  } catch {
    return defaultState();
  }
}

function sortAndRenumberExhibits(exhibits) {
  const sorted = [...exhibits].sort((a, b) => {
    const sevDiff = (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0);
    if (sevDiff !== 0) return sevDiff;
    const scoreDiff = (b.shameScore || 0) - (a.shameScore || 0);
    if (scoreDiff !== 0) return scoreDiff;
    return String(a.id).localeCompare(String(b.id));
  });
  return sorted.map((exhibit, index) => ({
    ...exhibit,
    catalogNumber: `CAT-${String(index + 1).padStart(2, '0')}`,
  }));
}

/**
 * Merge newly curated exhibits and repo audit records into persistent curator state,
 * deduplicating by stable exhibit `id` while preserving previously synthesized audio files.
 */
export function applyNightlyRound(
  previousState,
  {
    source,
    owner,
    repos = [],
    newExhibits = [],
    hourlyDelta = Array.from({ length: 24 }, () => 0),
    connectorsUsed = [],
    boxArchive = null,
    timestamp = new Date().toISOString(),
    note,
    maxOnDisplay = null,
  },
) {
  const state = {
    ...defaultState(),
    ...previousState,
    owner: owner || previousState?.owner || 'curator',
    updatedAt: timestamp,
    exhibitsById: { ...(previousState?.exhibitsById || {}) },
    reposByName: { ...(previousState?.reposByName || {}) },
    hourlyAllCommits: [...(previousState?.hourlyAllCommits || Array.from({ length: 24 }, () => 0))],
    rounds: [...(previousState?.rounds || [])],
  };

  let addedCount = 0;
  let existingCount = 0;

  for (const exhibit of newExhibits) {
    if (!exhibit?.id) continue;
    const prior = state.exhibitsById[exhibit.id];
    if (prior) {
      existingCount += 1;
      // Preserve previously synthesized Deepgram audio if the new pass didn't regenerate it
      const mergedAudio =
        exhibit.audioguide?.file
          ? exhibit.audioguide
          : prior.audioguide?.file
            ? { ...exhibit.audioguide, ...prior.audioguide }
            : exhibit.audioguide;
      state.exhibitsById[exhibit.id] = {
        ...prior,
        ...exhibit,
        audioguide: mergedAudio,
        firstCataloguedRound: prior.firstCataloguedRound ?? state.rounds.length + 1,
      };
    } else {
      addedCount += 1;
      state.exhibitsById[exhibit.id] = {
        ...exhibit,
        firstCataloguedRound: state.rounds.length + 1,
      };
    }
  }

  // Track hourly distribution only for newly inspected repos/commits without double counting exact repeats
  let commitsAuditedThisRound = 0;
  for (const r of repos) {
    const prevRepo = state.reposByName[r.repo];
    const inspected = Number(r.commitsInspected) || 0;
    commitsAuditedThisRound += inspected;
    if (!prevRepo) {
      for (let h = 0; h < 24; h += 1) {
        state.hourlyAllCommits[h] += Number(r.hourlyCounts?.[h]) || 0;
      }
    }
    state.reposByName[r.repo] = {
      repo: r.repo,
      url: r.url ?? prevRepo?.url ?? null,
      defaultBranch: r.defaultBranch || prevRepo?.defaultBranch || 'main',
      commitsInspected: Math.max(inspected, prevRepo?.commitsInspected || 0),
      lastAuditedAt: timestamp,
    };
  }

  // If callers passed an explicit hourlyDelta (when repo didn't carry per-repo hourlyCounts)
  if (repos.every((r) => !r.hourlyCounts) && Array.isArray(hourlyDelta) && hourlyDelta.length === 24) {
    for (let h = 0; h < 24; h += 1) {
      state.hourlyAllCommits[h] += Number(hourlyDelta[h]) || 0;
    }
  }

  const allExhibits = sortAndRenumberExhibits(Object.values(state.exhibitsById));
  // Sync renumbered catalog numbers back into map
  for (const ex of allExhibits) {
    state.exhibitsById[ex.id] = ex;
  }

  // The state keeps the whole catalog; the museum shows a balanced selection of it.
  const displayed = maxOnDisplay ? selectBalancedExhibits(allExhibits, maxOnDisplay) : allExhibits;

  // Compute exhibits count per repo
  const exhibitCountByRepo = new Map();
  for (const ex of displayed) {
    const repoName = ex.evidence?.repo || 'local/repo';
    exhibitCountByRepo.set(repoName, (exhibitCountByRepo.get(repoName) || 0) + 1);
  }
  const mergedRepos = Object.values(state.reposByName)
    .map((r) => ({
      ...r,
      exhibitsFound: exhibitCountByRepo.get(r.repo) || 0,
    }))
    .sort((a, b) => a.repo.localeCompare(b.repo));

  const roundNumber = state.rounds.length + 1;
  const roundId = `round-${String(roundNumber).padStart(3, '0')}`;
  const defaultNote =
    addedCount > 0
      ? `Round #${roundNumber}: ${addedCount} new exhibit(s) added to the Coal & Commits catalog (${existingCount} already catalogued).`
      : `Round #${roundNumber}: no new exhibits (${existingCount} already catalogued exhibit(s) verified).`;

  const roundRecord = {
    roundId,
    roundNumber,
    timestamp,
    source,
    reposInspected: repos.length,
    commitsAudited: commitsAuditedThisRound,
    newExhibits: addedCount,
    alreadyCatalogued: existingCount,
    totalExhibitsAfter: allExhibits.length,
    connectorsUsed: [...new Set(connectorsUsed)],
    boxArchive: boxArchive
      ? {
          archived: Boolean(boxArchive.archived),
          fileId: boxArchive.fileId ?? null,
          filename: boxArchive.filename,
          sha256: boxArchive.sha256,
        }
      : null,
    note: note || defaultNote,
  };

  state.rounds.push(roundRecord);

  return {
    state,
    roundRecord,
    exhibits: displayed,
    repos: mergedRepos,
  };
}

/**
 * Persist updated state snapshot and append the latest round to `rounds.jsonl`.
 */
export function saveCuratorState(stateDir, state, latestRound) {
  if (!stateDir) return;
  mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  writeFileSync(join(stateDir, STATE_FILE), JSON.stringify(state, null, 2) + '\n', 'utf8');
  if (latestRound) {
    appendFileSync(join(stateDir, ROUNDS_LOG), JSON.stringify(latestRound) + '\n', 'utf8');
  }
}

/**
 * Persist private-only Vault remediation records (`seal` -> `realSha`) inside `stateDir`
 * with restricted file permissions (`mode: 0o600`). NEVER written to public output bundles.
 */
export function savePrivateVaultRecords(
  stateDir,
  newRecords = [],
  timestamp = new Date().toISOString(),
  { vaultKeyId = null } = {},
) {
  if (!stateDir) return null;
  mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  const filePath = join(stateDir, PRIVATE_VAULT_FILE);

  const bySeal = new Map();
  if (existsSync(filePath)) {
    try {
      const existing = JSON.parse(readFileSync(filePath, 'utf8'));
      // Seals from another key no longer match any exhibit on display.
      const sameKey = !vaultKeyId || existing?.vaultKeyId === vaultKeyId;
      const priorList = sameKey && Array.isArray(existing?.records) ? existing.records : [];
      for (const rec of priorList) {
        if (rec?.seal) bySeal.set(rec.seal, rec);
      }
    } catch {
      // Overwrite corrupted private vault map with freshly extracted records
    }
  }

  for (const rec of Array.isArray(newRecords) ? newRecords : []) {
    if (!rec?.seal) continue;
    bySeal.set(rec.seal, {
      seal: rec.seal,
      repo: rec.repo,
      realSha: rec.realSha,
      date: rec.date,
      files: Array.isArray(rec.files) ? rec.files : [],
      findingsSummary: rec.findingsSummary || '',
    });
  }

  const payload = {
    version: 1,
    ...(vaultKeyId ? { vaultKeyId } : {}),
    updatedAt: timestamp,
    notice: 'PRIVATE VAULT REMEDIATION MAP. DO NOT PUBLISH OR COPY INTO PUBLIC MUSEUM BUNDLE.',
    records: [...bySeal.values()],
  };
  writeFileSync(filePath, JSON.stringify(payload, null, 2) + '\n', {
    encoding: 'utf8',
    mode: 0o600,
  });
  return filePath;
}
