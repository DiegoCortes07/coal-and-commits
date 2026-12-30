/**
 * Shared immutable contract for «El Museo de los Horrores».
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
    title: 'El Gran Commit Único',
    subtitle: 'Monolitos de cientos de líneas bautizados con tres letras',
    tagline: '«update» — 42 archivos, 1.840 líneas, cero contexto.',
    accent: 'amber',
    defaultSeverity: SEVERITIES.HIGH,
    icon: 'monolith',
  },
  {
    id: 'fix-eterno',
    roman: 'II',
    title: 'El Fix Eterno',
    subtitle: 'Cadenas consecutivas de fix, fix2, ahora sí y otra vez',
    tagline: 'Cuando el historial de Git parece una súplica en tiempo real.',
    accent: 'amber',
    defaultSeverity: SEVERITIES.MEDIUM,
    icon: 'loop',
  },
  {
    id: 'archivo-inmortal',
    roman: 'III',
    title: 'El Archivo que Nunca Duerme',
    subtitle: 'Copias fantasma: final_final_v2, _old, _backup y _copia',
    tagline: 'Git existe desde 2005, pero estos archivos nunca se enteraron.',
    accent: 'amber',
    defaultSeverity: SEVERITIES.MEDIUM,
    icon: 'ghost-file',
  },
  {
    id: 'madrugada-panico',
    roman: 'IV',
    title: 'Madrugada de Pánico',
    subtitle: 'Commits nacidos entre la 01:00 y las 05:30 hora local',
    tagline: 'Ningún refactor bueno comenzó a las 03:42 de la mañana.',
    accent: 'amber',
    defaultSeverity: SEVERITIES.HIGH,
    icon: 'moon',
  },
  {
    id: 'borrar-y-pegar',
    roman: 'V',
    title: 'El Día que Borraste y Volviste a Pegar',
    subtitle: 'Reverts de reverts y archivos borrados que resucitan al instante',
    tagline: 'El péndulo emocional del historial de producción.',
    accent: 'amber',
    defaultSeverity: SEVERITIES.HIGH,
    icon: 'pendulum',
  },
  {
    id: 'boveda-censurada',
    roman: 'VI',
    title: 'La Bóveda Censurada',
    subtitle: 'Datos sensibles detectados, tachados y señalados sin exhibir su valor',
    tagline: 'Censurado en origen. Nunca almacenado, nunca narrado, nunca expuesto.',
    accent: 'crimson',
    defaultSeverity: SEVERITIES.CRITICAL,
    icon: 'vault',
  },
]);

export const WING_MAP = Object.freeze(
  Object.fromEntries(WINGS.map((wing) => [wing.id, wing])),
);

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
    author: typeof raw?.author === 'string' && raw.author.trim() ? raw.author.trim().slice(0, 100) : 'autor',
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
