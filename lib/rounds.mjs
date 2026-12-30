import { existsSync, mkdirSync, readFileSync, appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SEVERITY_RANK } from './schema.mjs';

const STATE_FILE = 'museum-state.json';
const ROUNDS_LOG = 'rounds.jsonl';

function defaultState() {
  return {
    version: 1,
    owner: 'curador',
    updatedAt: null,
    exhibitsById: {},
    reposByName: {},
    hourlyAllCommits: Array.from({ length: 24 }, () => 0),
    rounds: [],
  };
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
    return {
      ...defaultState(),
      ...parsed,
      exhibitsById:
        parsed?.exhibitsById && typeof parsed.exhibitsById === 'object' ? parsed.exhibitsById : {},
      reposByName:
        parsed?.reposByName && typeof parsed.reposByName === 'object' ? parsed.reposByName : {},
      hourlyAllCommits:
        Array.isArray(parsed?.hourlyAllCommits) && parsed.hourlyAllCommits.length === 24
          ? parsed.hourlyAllCommits.map((n) => Number(n) || 0)
          : Array.from({ length: 24 }, () => 0),
      rounds: Array.isArray(parsed?.rounds) ? parsed.rounds : [],
    };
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
  },
) {
  const state = {
    ...defaultState(),
    ...previousState,
    owner: owner || previousState?.owner || 'curador',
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

  // Compute exhibits count per repo
  const exhibitCountByRepo = new Map();
  for (const ex of allExhibits) {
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
  const roundId = `ronda-${String(roundNumber).padStart(3, '0')}`;
  const defaultNote =
    addedCount > 0
      ? `Ronda nocturna #${roundNumber}: ${addedCount} pieza(s) nueva(s) incorporada(s) al catálogo (${existingCount} ya catalogada(s)).`
      : `Ronda nocturna #${roundNumber}: sin piezas nuevas (${existingCount} pieza(s) ya catalogada(s) verificada(s)).`;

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
    exhibits: allExhibits,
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
