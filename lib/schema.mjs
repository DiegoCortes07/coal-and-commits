/**
 * Shared immutable contract for «Coal & Commits» (Santa's Archive of Questionable Git History).
 * All detectors, connectors, local git extractors, nightly rounds,
 * static bundle generators, HTTP server endpoints, and web UI consume
 * the shapes and wing definitions exported here.
 */

export const MUSEUM_VERSION = 1;

export const SEVERITIES = Object.freeze({
  CRITICAL: 'critica',
  HIGH: 'alta',
  MEDIUM: 'media',
  LOW: 'baja',
});

export const SEVERITY_RANK = Object.freeze({
  critica: 4,
  alta: 3,
  media: 2,
  baja: 1,
});

export const WINGS = Object.freeze([
  {
    id: 'gran-commit-unico',
    roman: 'I',
    title: 'The Grand Monolith',
    subtitle: 'Massive multi-file dumps baptized with a three-letter message',
    tagline: '"update" — 42 files, 1,840 lines, zero context.',
    accent: 'amber',
    defaultSeverity: SEVERITIES.HIGH,
    icon: 'monolith',
  },
  {
    id: 'fix-eterno',
    roman: 'II',
    title: 'The Eternal Fix',
    subtitle: 'Back-to-back streaks of fix, fix2, again, and pls work',
    tagline: 'When Git history reads like a live cry for help.',
    accent: 'amber',
    defaultSeverity: SEVERITIES.MEDIUM,
    icon: 'loop',
  },
  {
    id: 'archivo-inmortal',
    roman: 'III',
    title: 'The File That Never Sleeps',
    subtitle: 'Ghost copies: final_final_v2, _old, _backup, and _copy',
    tagline: 'Git has existed since 2005, yet these files never got the memo.',
    accent: 'amber',
    defaultSeverity: SEVERITIES.MEDIUM,
    icon: 'ghost-file',
  },
  {
    id: 'madrugada-panico',
    roman: 'IV',
    title: '3 AM Panic',
    subtitle: 'Commits authored between 01:00 and 05:30 local time',
    tagline: 'No good refactor ever started at 3:42 in the morning.',
    accent: 'amber',
    defaultSeverity: SEVERITIES.HIGH,
    icon: 'moon',
  },
  {
    id: 'borrar-y-pegar',
    roman: 'V',
    title: 'Delete, Regret, Paste',
    subtitle: 'Reverts of reverts and deleted files resurrected minutes later',
    tagline: 'The emotional pendulum of production history.',
    accent: 'amber',
    defaultSeverity: SEVERITIES.HIGH,
    icon: 'pendulum',
  },
  {
    id: 'boveda-censurada',
    roman: 'VI',
    title: 'The Redacted Vault',
    subtitle: 'Sensitive data caught, blacked out, and flagged without exposing its value',
    tagline: 'Redacted at ingestion. Never stored, never spoken, never leaked.',
    accent: 'crimson',
    defaultSeverity: SEVERITIES.CRITICAL,
    icon: 'vault',
  },
  {
    id: 'mensaje-criptico',
    roman: 'VII',
    title: 'The Cryptic Whisper',
    subtitle: 'One-word riddles like "update", "wip", "stuff", or a lone dot',
    tagline: 'Future you is squinting at git log trying to decode "changes".',
    accent: 'amber',
    defaultSeverity: SEVERITIES.MEDIUM,
    icon: 'whisper',
  },
  {
    id: 'fin-de-semana',
    roman: 'VIII',
    title: 'Friday & Weekend Push',
    subtitle: 'Brave Friday evening deploys and Saturday/Sunday code marathons',
    tagline: 'Who needs a peaceful weekend when production beckons on Friday at 6 PM?',
    accent: 'amber',
    defaultSeverity: SEVERITIES.MEDIUM,
    icon: 'weekend',
  },
  {
    id: 'gran-purga',
    roman: 'IX',
    title: 'The Great Purge',
    subtitle: 'Commits where far more code was vaporized than written',
    tagline: 'Nothing feels cleaner than deleting hundreds of lines in one bold sweep.',
    accent: 'amber',
    defaultSeverity: SEVERITIES.MEDIUM,
    icon: 'purge',
  },
  {
    id: 'avalancha-deps',
    roman: 'X',
    title: 'Dependency Avalanche',
    subtitle: 'Lockfile storms and package bumps rewriting thousands of lines',
    tagline: 'One tiny version bump. Three thousand lockfile lines later.',
    accent: 'amber',
    defaultSeverity: SEVERITIES.LOW,
    icon: 'deps',
  },
  {
    id: 'espejismo-docs',
    roman: 'XI',
    title: 'The README Mirage',
    subtitle: 'Back-to-back README polishes, badge tweaks, and docs-only typo streaks',
    tagline: 'Four commits to align one Markdown badge — peak holiday perfectionism.',
    accent: 'amber',
    defaultSeverity: SEVERITIES.LOW,
    icon: 'docs',
  },
  {
    id: 'reliquia-genesis',
    roman: 'XII',
    title: 'The Genesis Relic',
    subtitle: 'Single-day commit sprints and archaeological first commits from the archive',
    tagline: 'Every great repository begins with a spark — or a five-commit marathon.',
    accent: 'amber',
    defaultSeverity: SEVERITIES.LOW,
    icon: 'genesis',
  },
]);

export const WING_MAP = Object.freeze(
  Object.fromEntries(WINGS.map((wing) => [wing.id, wing])),
);

export const CORE_WING_IDS = Object.freeze([
  'gran-commit-unico',
  'fix-eterno',
  'archivo-inmortal',
  'madrugada-panico',
  'borrar-y-pegar',
  'boveda-censurada',
]);

export const VALID_WING_IDS = Object.freeze(WINGS.map((wing) => wing.id));

/**
 * Valid connector statuses across GitHub, Deepgram, Pinecone, and Box.
 */
export const CONNECTOR_STATUS = Object.freeze({
  CONNECTED: 'connected',
  AVAILABLE: 'available',
  RESTRICTED: 'restricted',
  NOT_FOUND: 'not_found',
  OFFLINE: 'offline',
  ERROR: 'error',
});

/**
 * Stable deterministic exhibit identity used for deduplication across nightly rounds.
 * @param {string} wingId
 * @param {string} repo
 * @param {string} sha
 * @param {string} [qualifier]
 */
export function makeExhibitId(wingId, repo, sha, qualifier = '') {
  const slugRepo = String(repo || 'repo')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  const shortSha = String(sha || '0000000').slice(0, 7).toLowerCase();
  const extra = qualifier
    ? '-' +
      String(qualifier)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 24)
    : '';
  return `${wingId}--${slugRepo}--${shortSha}${extra}`;
}

/**
 * Extract local hour (0-23) and formatted local time directly from an ISO-8601
 * timestamp string with offset (e.g. "2026-11-14T03:42:18-03:00"), without
 * shifting to the host machine timezone.
 */
export function parseLocalClock(isoWithOffset) {
  if (typeof isoWithOffset !== 'string') return null;
  const match = isoWithOffset.match(
    /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/,
  );
  if (!match) return null;
  const datePart = match[1];
  const hour = Number(match[2]);
  const minute = Number(match[3]);
  const second = Number(match[4] ?? '0');
  const offset = match[5] ?? 'Z';
  if (hour > 23 || minute > 59 || second > 59) return null;
  const parsedMs = Date.parse(isoWithOffset);
  if (!Number.isFinite(parsedMs)) return null;
  return {
    date: datePart,
    hour,
    minute,
    second,
    offset,
    hhmm: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    dayOfWeek: new Date(
      Date.UTC(
        Number(datePart.slice(0, 4)),
        Number(datePart.slice(5, 7)) - 1,
        Number(datePart.slice(8, 10)),
      ),
    ).getUTCDay(),
    iso: isoWithOffset,
  };
}

/**
 * Return a usable IANA time zone name, or null when the runtime does not know it.
 */
export function normalizeTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || !/^[A-Za-z0-9_+\-/]{1,64}$/.test(timeZone)) return null;
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

/**
 * GitHub's API reports commit dates in UTC and drops the author's offset. Rewrite such a
 * timestamp as the same instant in `timeZone`, e.g. "2026-11-14T06:42:18Z" becomes
 * "2026-11-14T03:42:18-03:00". Timestamps that already carry an offset are left alone.
 */
export function toZonedIso(iso, timeZone) {
  const zone = normalizeTimeZone(timeZone);
  if (!zone || typeof iso !== 'string' || !/(?:Z|\+00:?00)$/.test(iso)) return iso;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(new Date(ms))
      .map((p) => [p.type, p.value]),
  );
  const local = `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
  const offsetMin = Math.round((Date.parse(`${local}Z`) - Math.floor(ms / 1000) * 1000) / 60000);
  if (offsetMin === 0) return iso;
  const abs = Math.abs(offsetMin);
  const pad = (n) => String(n).padStart(2, '0');
  return `${local}${offsetMin < 0 ? '-' : '+'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/**
 * Build a verifiable GitHub commit URL when the repository is an owner/name slug.
 */
export function githubCommitUrl(repo, sha) {
  if (
    typeof repo !== 'string' ||
    typeof sha !== 'string' ||
    !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?\/[A-Za-z0-9_.-]{1,100}$/.test(repo) ||
    !/^[a-f0-9]{7,40}$/i.test(sha)
  ) {
    return null;
  }
  return `https://github.com/${repo}/commit/${sha}`;
}

/**
 * Normalize a single commit record entering the detector pipeline.
 * Ensures safe bounds and predictable fields across GitHub API, local Git, and demo fixtures.
 */
export function normalizeCommit(raw) {
  const sha = typeof raw?.sha === 'string' ? raw.sha.trim() : '';
  const message = typeof raw?.message === 'string' ? raw.message : '';
  const subject = message.split(/\r?\n/, 1)[0].trim().slice(0, 200);
  const files = Array.isArray(raw?.files)
    ? raw.files
        .filter((f) => f && typeof f.path === 'string' && f.path.trim())
        .map((f) => ({
          path: f.path.replace(/\\/g, '/').replace(/^\/+/, ''),
          status: typeof f.status === 'string' ? f.status : 'modified',
          additions: Number.isFinite(Number(f.additions)) ? Math.max(0, Number(f.additions)) : 0,
          deletions: Number.isFinite(Number(f.deletions)) ? Math.max(0, Number(f.deletions)) : 0,
          patch: typeof f.patch === 'string' ? f.patch : '',
        }))
    : [];

  const totalAdditions =
    Number.isFinite(Number(raw?.additions)) && Number(raw.additions) >= 0
      ? Number(raw.additions)
      : files.reduce((sum, f) => sum + f.additions, 0);
  const totalDeletions =
    Number.isFinite(Number(raw?.deletions)) && Number(raw.deletions) >= 0
      ? Number(raw.deletions)
      : files.reduce((sum, f) => sum + f.deletions, 0);

  return {
    repo: typeof raw?.repo === 'string' ? raw.repo.trim() : 'local/repo',
    sha,
    shortSha: sha.slice(0, 7),
    author: typeof raw?.author === 'string' && raw.author.trim() ? raw.author.trim().slice(0, 100) : 'author',
    date: typeof raw?.date === 'string' ? raw.date.trim() : new Date(0).toISOString(),
    message,
    subject,
    additions: totalAdditions,
    deletions: totalDeletions,
    files,
    isMerge: Boolean(raw?.isMerge) || /^Merge\s+(branch|pull request|remote-tracking)/i.test(subject),
  };
}

/**
 * Compute summary statistics for a complete museum exhibition catalog.
 */
export function computeMuseumStats(exhibits, repos = [], rounds = []) {
  const byWing = Object.fromEntries(WINGS.map((w) => [w.id, 0]));
  const bySeverity = { critica: 0, alta: 0, media: 0, baja: 0 };
  const byHour = Array.from({ length: 24 }, () => 0);
  let redactedSecretsCount = 0;
  let audioGeneratedCount = 0;

  for (const exhibit of exhibits) {
    if (byWing[exhibit.wing] !== undefined) byWing[exhibit.wing] += 1;
    if (bySeverity[exhibit.severity] !== undefined) bySeverity[exhibit.severity] += 1;
    const clock = parseLocalClock(exhibit.evidence?.date);
    if (clock) byHour[clock.hour] += 1;
    if (exhibit.wing === 'boveda-censurada') {
      redactedSecretsCount += Number(exhibit.metrics?.secretFindingsCount || 1);
    }
    if (exhibit.audioguide?.file || exhibit.audio?.file) audioGeneratedCount += 1;
  }

  const totalCommitsAudited = repos.reduce(
    (sum, r) => sum + (Number.isFinite(Number(r.commitsInspected)) ? Number(r.commitsInspected) : 0),
    0,
  );

  return {
    totalExhibits: exhibits.length,
    totalRepos: repos.length,
    totalCommitsAudited,
    totalRounds: rounds.length,
    redactedSecretsCount,
    audioGeneratedCount,
    byWing,
    bySeverity,
    byHour,
  };
}
