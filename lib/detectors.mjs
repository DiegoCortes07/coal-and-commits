/**
 * Complete 6-wing commit forensics and museum curation engine for «El Museo de los Horrores».
 *
 * All detectors consume normalized commit records from `lib/schema.mjs`, enforce
 * zero-leak secret redaction via `lib/redact.mjs`, pair witty Spanish plaques with
 * actionable engineering lessons (`lib/lessons.mjs`), and compose ~20s Spanish
 * audioguide scripts (`lib/audioguide.mjs`).
 */

import {
  WINGS,
  WING_MAP,
  VALID_WING_IDS,
  SEVERITIES,
  SEVERITY_RANK,
  makeExhibitId,
  parseLocalClock,
  githubCommitUrl,
  normalizeCommit,
} from './schema.mjs';
import { scanSecretsInText, scanSensitiveFilename, redactText } from './redact.mjs';
import { buildLesson } from './lessons.mjs';
import { composeAudioguide } from './audioguide.mjs';

function clampScore(value) {
  return Math.max(1, Math.min(100, Math.round(Number(value) || 50)));
}

function toRelatedCommit(commit, repo) {
  const safeRepo = commit.repo || repo;
  return {
    sha: commit.sha,
    shortSha: commit.shortSha || commit.sha.slice(0, 7),
    subject: redactText(commit.subject || ''),
    date: commit.date,
    commitUrl: githubCommitUrl(safeRepo, commit.sha),
  };
}

function sortCommitsChronologically(commits) {
  return commits
    .map((commit, index) => ({ commit, index, ts: Date.parse(commit.date) || 0 }))
    .sort((a, b) => a.ts - b.ts || a.index - b.index)
    .map((item) => item.commit);
}

function minutesBetween(dateA, dateB) {
  const msA = Date.parse(dateA);
  const msB = Date.parse(dateB);
  if (!Number.isFinite(msA) || !Number.isFinite(msB)) return 0;
  return Math.max(0, Math.round(Math.abs(msB - msA) / 60000));
}

function finalizeExhibit({
  wing,
  repo,
  commit,
  qualifier = '',
  title,
  subtitle,
  severity,
  shameScore,
  curatorNote,
  files,
  excerpt,
  relatedCommits = [],
  redacted = false,
  redactionSummary = null,
  metrics = {},
  tags = [],
}) {
  if (!VALID_WING_IDS.includes(wing)) {
    throw new Error(`Unknown museum wing: ${wing}`);
  }

  const rawSubject = commit.subject || '';
  const safeSubject = redactText(rawSubject);
  const rawExcerpt = excerpt || '';
  const safeExcerpt = redactText(rawExcerpt);
  const autoRedacted = safeSubject !== rawSubject || safeExcerpt !== rawExcerpt;
  const isRedacted = Boolean(redacted || autoRedacted);
  const finalRedactionSummary = isRedacted
    ? redactText(redactionSummary || 'Valores sensibles censurados automáticamente en la evidencia.')
    : null;

  const clock = parseLocalClock(commit.date);
  const cleanFiles = [...new Set((files || []).map((f) => redactText(String(f || '').trim())).filter(Boolean))].slice(
    0,
    12,
  );

  const evidence = {
    repo: redactText(repo),
    sha: commit.sha,
    shortSha: commit.shortSha || commit.sha.slice(0, 7),
    commitUrl: githubCommitUrl(repo, commit.sha),
    author: redactText(commit.author || 'autor'),
    date: commit.date,
    localTime: clock ? clock.hhmm : null,
    subject: safeSubject,
    files: cleanFiles,
    excerpt: safeExcerpt,
    relatedCommits: relatedCommits.map((rc) => ({
      sha: rc.sha,
      shortSha: rc.shortSha || String(rc.sha || '').slice(0, 7),
      subject: redactText(rc.subject || ''),
      date: rc.date,
      commitUrl: rc.commitUrl ?? githubCommitUrl(repo, rc.sha),
    })),
    redacted: isRedacted,
    redactionSummary: finalRedactionSummary,
  };

  const finalTitle = redactText(title);
  const finalSubtitle = redactText(subtitle);
  const finalNote = redactText(curatorNote);
  const lesson = buildLesson(wing, evidence, metrics);
  const audioguide = composeAudioguide(wing, {
    title: finalTitle,
    subtitle: finalSubtitle,
    evidence,
    metrics,
    lesson,
  });

  const cleanTags = [
    ...new Set([wing, ...(tags || [])].map((t) => redactText(String(t || '').trim().toLowerCase())).filter(Boolean)),
  ];

  return {
    id: makeExhibitId(wing, repo, commit.sha, qualifier),
    catalogNumber: 'CAT-00',
    wing,
    title: finalTitle,
    subtitle: finalSubtitle,
    severity: wing === 'boveda-censurada' ? SEVERITIES.CRITICAL : severity,
    shameScore: clampScore(shameScore),
    curatorNote: finalNote,
    evidence,
    metrics,
    audioguide,
    lesson,
    tags: cleanTags,
  };
}

// ---------------------------------------------------------------------------
// Wing I: gran-commit-unico («El Gran Commit Único»)
// ---------------------------------------------------------------------------

const CONVENTIONAL_COMMIT_RE =
  /^(?:feat|fix|refactor|docs|chore|test|perf|ci|build|style|revert)(?:\([^)]+\))?!?:\s+(.+)$/i;

const VAGUE_EXACT_RE =
  /^(?:update[sd]?|changes?|wip|stuff|final\d*|asdf[a-z]*|qwerty|fix(?:es|ed)?|commit|misc|cosas|cambios?|actualizaci[oó]n|actualizar|subir|subiendo|prueba[s]?|test[s]?|temp|tmp|ok|done|listo|s[ií]|idk|lol|xd|init|initial|first|todo|all|refactor|more\s+changes|some\s+changes|update\s+files|varios\s+cambios|muchos\s+cambios|[.\-!?_]+)(?:\s*[.\-!?_\d]*)$/i;

function classifyCommitMessage(subject) {
  const trimmed = String(subject || '').trim();
  if (!trimmed) return { poor: true, egregious: true };

  const conv = trimmed.match(CONVENTIONAL_COMMIT_RE);
  if (conv) {
    const desc = conv[1].trim();
    if (desc.length >= 12 && !VAGUE_EXACT_RE.test(desc)) {
      return { poor: false, egregious: false };
    }
    if (VAGUE_EXACT_RE.test(desc)) {
      return { poor: true, egregious: desc.length <= 8 };
    }
  }

  if (VAGUE_EXACT_RE.test(trimmed)) {
    return { poor: true, egregious: true };
  }
  if (trimmed.length <= 12) {
    return { poor: true, egregious: trimmed.length <= 8 };
  }
  return { poor: false, egregious: false };
}

function detectGranCommitUnico(commits, repo) {
  const exhibits = [];

  for (const commit of commits) {
    if (commit.isMerge) continue;
    const fileCount = commit.files.length;
    const totalLines = commit.additions + commit.deletions;
    const msgClass = classifyCommitMessage(commit.subject);

    const largeBlast = (fileCount >= 8 || totalLines >= 350) && msgClass.poor;
    const mediumEgregious = fileCount >= 5 && totalLines >= 150 && msgClass.egregious;
    if (!largeBlast && !mediumEgregious) continue;

    const score = clampScore(
      54 +
        Math.min(20, fileCount * 1.5) +
        Math.min(20, totalLines / 30) +
        (commit.subject.length <= 6 ? 6 : 0),
    );
    const severity =
      totalLines >= 450 || fileCount >= 10 || score >= 76 ? SEVERITIES.HIGH : SEVERITIES.MEDIUM;

    const topFiles = commit.files
      .slice(0, 5)
      .map((f) => `${f.path} (+${f.additions}/-${f.deletions})`)
      .join(', ');

    const safeSubj = redactText(commit.subject || '(vacío)');
    exhibits.push(
      finalizeExhibit({
        wing: 'gran-commit-unico',
        repo,
        commit,
        title: `Monolito «${safeSubj.slice(0, 24)}» en ${fileCount} archivos`,
        subtitle: `${totalLines} líneas alteradas (+${commit.additions}/-${commit.deletions}) con cero contexto`,
        severity,
        shameScore: score,
        curatorNote:
          `Una pieza de arquitectura brutalista: ${fileCount} archivos y ${totalLines} líneas empaquetadas bajo la lacónica inscripción «${safeSubj}». ` +
          `Quien intente pasar git bisect por ${commit.shortSha} descubrirá que toda la temporada sucedió en un solo capítulo. ` +
          `Admiramos la valentía, pero pedimos commits atómicos para la próxima exposición.`,
        files: commit.files.map((f) => f.path),
        excerpt: `Commit ${commit.shortSha} («${safeSubj}»): ${fileCount} archivos, +${commit.additions}/-${commit.deletions}. Muestra: ${topFiles || 'sin desglose de archivos'}.`,
        metrics: {
          filesChanged: fileCount,
          additions: commit.additions,
          deletions: commit.deletions,
          totalLines,
          subjectLength: commit.subject.length,
        },
        tags: ['monolito', 'mensaje-vago', 'blast-radius'],
      }),
    );
  }

  return exhibits;
}

// ---------------------------------------------------------------------------
// Wing II: fix-eterno («El Fix Eterno»)
// ---------------------------------------------------------------------------

const FIX_RETRY_STRONG_RE =
  /\b(?:fix\d*|fixed|fixes|fixing|fix\s+again|typo[s]?|otra\s+vez|ahora\s+s[ií]|arreglado|arreglar|arreglo|pls|plz|please\s+work|por\s+favor|wip|oops|ups|whoops|hotfix|debug|remove\s+(?:console\.?log|log)|quitar\s+log|borrar\s+log|console\.log|try\s+again|reintento|intento\s*\d*|maybe\s+now|should\s+work|forgot|olvid[eé]|me\s+falt[oó])\b/i;

const DESPERATION_RE =
  /\b(?:otra\s+vez|ahora\s+s[ií]|pls|plz|please\s+work|oops|ups|whoops|fix\d+|fix\s+again|typo|console\.log|wip|try\s+again|forgot|olvid[eé])\b/i;

const SHORT_TEST_RETRY_RE = /^(?:test|testing|prueba|pruebas)\b/i;

function isFixRetryCommit(commit) {
  if (commit.isMerge) return false;
  const subj = commit.subject.trim();
  if (!subj) return false;

  // Avoid flagging substantial feature/docs/refactor commits unless they explicitly carry retry signals
  if (/^(?:feat|docs|refactor)(?:\([^)]+\))?!?:/i.test(subj) && subj.length > 32 && !DESPERATION_RE.test(subj)) {
    return false;
  }

  if (FIX_RETRY_STRONG_RE.test(subj)) return true;
  if (SHORT_TEST_RETRY_RE.test(subj) && subj.length <= 28) return true;
  return false;
}

function detectFixEterno(commits, repo) {
  const ordered = sortCommitsChronologically(commits).filter((c) => !c.isMerge);
  const streaks = [];
  let current = [];

  for (const commit of ordered) {
    if (isFixRetryCommit(commit)) {
      if (current.length > 0) {
        const prev = current[current.length - 1];
        const gapHours = minutesBetween(prev.date, commit.date) / 60;
        if (gapHours > 720 && current.length >= 3) {
          streaks.push(current);
          current = [];
        }
      }
      current.push(commit);
    } else {
      if (current.length >= 3) streaks.push(current);
      current = [];
    }
  }
  if (current.length >= 3) streaks.push(current);

  const exhibits = [];
  for (const streak of streaks) {
    const first = streak[0];
    const last = streak[streak.length - 1];
    const elapsedMinutes = minutesBetween(first.date, last.date);

    const fileCounts = new Map();
    for (const c of streak) {
      for (const f of c.files) {
        fileCounts.set(f.path, (fileCounts.get(f.path) || 0) + 1);
      }
    }
    const sortedFiles = [...fileCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const thrashedFiles = sortedFiles.filter(([, count]) => count >= 2).map(([p]) => p);
    const allFiles = sortedFiles.map(([p]) => p);
    const reportedFiles = thrashedFiles.length > 0 ? thrashedFiles : allFiles;

    const score = clampScore(
      50 +
        Math.min(35, (streak.length - 2) * 10) +
        (elapsedMinutes <= 180 ? 10 : 0) +
        (thrashedFiles.length > 0 ? 5 : 0),
    );
    const severity = streak.length >= 5 || score >= 78 ? SEVERITIES.HIGH : SEVERITIES.MEDIUM;

    const trailSummary = streak
      .slice(0, 6)
      .map((c) => `${c.shortSha} «${redactText(c.subject)}»`)
      .join(' → ');

    exhibits.push(
      finalizeExhibit({
        wing: 'fix-eterno',
        repo,
        commit: last,
        qualifier: `racha-${streak.length}`,
        title: `Racha de ${streak.length} fixes consecutivos`,
        subtitle:
          elapsedMinutes > 0
            ? `${streak.length} reintentos en ${elapsedMinutes} min sobre ${reportedFiles[0] || repo}`
            : `${streak.length} reintentos seguidos en el historial`,
        severity,
        shameScore: score,
        curatorNote:
          `Una coreografía de esperanza y resiliencia: ${streak.length} commits consecutivos intentando domar el mismo problema` +
          `${elapsedMinutes > 0 ? ` en apenas ${elapsedMinutes} minutos` : ''}. ` +
          `Cada mensaje suena un poco más suplicante que el anterior mientras ${reportedFiles[0] || 'el repositorio'} acumulaba parches. ` +
          `Testear en local y compactar la rama habría ahorrado varias canas al historial.`,
        files: reportedFiles,
        excerpt: `Secuencia completa (${streak.length} commits): ${trailSummary}.`,
        relatedCommits: streak.map((c) => toRelatedCommit(c, repo)),
        metrics: {
          streakLength: streak.length,
          elapsedMinutes,
          thrashedFilesCount: thrashedFiles.length,
          totalCommitsInStreak: streak.length,
        },
        tags: ['racha-fix', 'reintentos', 'ruido-historial'],
      }),
    );
  }

  return exhibits;
}

// ---------------------------------------------------------------------------
// Wing III: archivo-inmortal («El Archivo que Nunca Duerme»)
// ---------------------------------------------------------------------------

const HAUNTED_FILE_PATTERNS = Object.freeze([
  { id: 'final-final', re: /final[\s._-]*final/i, weight: 16 },
  { id: 'final-numbered', re: /final[\s._-]*\d+(?:\.[^.]+)?$/i, weight: 14 },
  { id: 'suffix-definitivo', re: /[._\s-]definitivo(?:\.[^.]+)?$/i, weight: 14 },
  { id: 'suffix-final', re: /[._\s-]final(?:\.[^.]+)?$/i, weight: 10 },
  { id: 'suffix-version', re: /[._\s-]v[2-9]\d*(?:\.[^.]+)?$/i, weight: 10 },
  { id: 'suffix-old', re: /[._\s-]old(?:\.[^.]+)?$/i, weight: 10 },
  { id: 'suffix-bak', re: /(?:[._\s-]bak(?:\.[^.]+)?$|\.bak$)/i, weight: 12 },
  { id: 'suffix-backup', re: /[._\s-]backup(?:\.[^.]+)?$/i, weight: 12 },
  { id: 'suffix-copia', re: /(?:[._\s-]copia(?:\.[^.]+)?$|^copia[\s_-]+de[\s_-]+)/i, weight: 12 },
  { id: 'suffix-copy', re: /(?:[._\s-]copy(?:\.[^.]+)?$|^copy[\s_-]+of[\s_-]+)/i, weight: 12 },
  { id: 'suffix-nuevo', re: /[._\s-]nuevo(?:\.[^.]+)?$/i, weight: 9 },
  { id: 'suffix-respaldo', re: /[._\s-]respaldo(?:\.[^.]+)?$/i, weight: 12 },
  { id: 'suffix-temp', re: /(?:[._\s-](?:temp|tmp)(?:\.[^.]+)?$|\.tmp$)/i, weight: 10 },
  { id: 'ext-orig', re: /\.orig$/i, weight: 12 },
]);

function matchHauntedFile(filePath) {
  const normalized = String(filePath || '').replace(/\\/g, '/').trim();
  const base = normalized.split('/').pop() || '';
  if (!base) return [];
  const matched = [];
  for (const pat of HAUNTED_FILE_PATTERNS) {
    if (pat.re.test(base)) matched.push(pat);
  }
  return matched;
}

function buildSiblingClusterKey(filePath) {
  const normalized = String(filePath || '').replace(/\\/g, '/').trim();
  const parts = normalized.split('/');
  const base = parts.pop() || '';
  const dir = parts.join('/');

  let working = base.toLowerCase();
  // Strip trailing backup extensions like .bak / .orig / .tmp
  working = working.replace(/\.(?:bak|orig|tmp)$/i, '');

  const dotIdx = working.lastIndexOf('.');
  let stem = dotIdx > 0 ? working.slice(0, dotIdx) : working;
  const ext = dotIdx > 0 ? working.slice(dotIdx) : '';

  stem = stem.replace(/^(?:copy[\s_-]+of|copia[\s_-]+de)[\s_-]+/i, '');
  let prev = '';
  while (prev !== stem) {
    prev = stem;
    stem = stem.replace(
      /(?:[._\s-]+(?:final|v\d+|old|bak|backup|copia|copy|nuevo|new|definitivo|respaldo|temp|tmp)|final\d*)$/i,
      '',
    );
  }
  stem = stem.replace(/[._\s-]+$/g, '') || base.toLowerCase();
  return `${dir}::${stem}::${ext}`;
}

function detectArchivoInmortal(commits, repo) {
  const ordered = sortCommitsChronologically(commits);

  // Pass 1: map sibling version clusters across non-removed files
  const siblingClusters = new Map();
  const clusterCommits = new Map();
  for (const commit of ordered) {
    for (const file of commit.files) {
      if (file.status === 'removed') continue;
      const key = buildSiblingClusterKey(file.path);
      if (!siblingClusters.has(key)) siblingClusters.set(key, new Set());
      siblingClusters.get(key).add(file.path);
      if (!clusterCommits.has(key)) clusterCommits.set(key, []);
      const list = clusterCommits.get(key);
      if (!list.some((c) => c.sha === commit.sha)) list.push(commit);
    }
  }

  // Pass 2: collect haunted clusters
  const hauntedByCluster = new Map();
  for (const commit of ordered) {
    for (const file of commit.files) {
      if (file.status === 'removed') continue;
      const matches = matchHauntedFile(file.path);
      if (matches.length === 0) continue;

      const key = buildSiblingClusterKey(file.path);
      if (!hauntedByCluster.has(key)) {
        hauntedByCluster.set(key, {
          key,
          primaryCommit: commit,
          hauntedFiles: new Set(),
          patternIds: new Set(),
          maxWeight: 0,
        });
      }
      const entry = hauntedByCluster.get(key);
      entry.primaryCommit = commit;
      entry.hauntedFiles.add(file.path);
      for (const m of matches) {
        entry.patternIds.add(m.id);
        if (m.weight > entry.maxWeight) entry.maxWeight = m.weight;
      }
    }
  }

  const exhibits = [];
  for (const entry of hauntedByCluster.values()) {
    const hauntedFiles = [...entry.hauntedFiles].sort();
    const siblings = [...(siblingClusters.get(entry.key) || hauntedFiles)].sort();
    const related = (clusterCommits.get(entry.key) || [entry.primaryCommit]).slice(-5);
    const primaryFile = hauntedFiles[0];
    const stemName = primaryFile.split('/').pop() || primaryFile;

    const score = clampScore(
      46 +
        Math.min(24, hauntedFiles.length * 10) +
        entry.maxWeight +
        (siblings.length >= 2 ? Math.min(16, siblings.length * 5) : 0),
    );
    const severity = score >= 75 || siblings.length >= 3 ? SEVERITIES.HIGH : SEVERITIES.MEDIUM;

    exhibits.push(
      finalizeExhibit({
        wing: 'archivo-inmortal',
        repo,
        commit: entry.primaryCommit,
        qualifier: stemName,
        title: `Copia fantasma «${stemName}»`,
        subtitle:
          siblings.length >= 2
            ? `${hauntedFiles.length} archivo(s) fantasma conviviendo en un clúster de ${siblings.length} variantes`
            : `Archivo con nomenclatura inmortal detectado en ${repo}`,
        severity,
        shameScore: score,
        curatorNote:
          `Git nació en 2005 para versionar archivos sin renombrarlos, pero «${stemName}» decidió no arriesgarse. ` +
          `${siblings.length >= 2 ? `En la misma carpeta conviven ${siblings.length} variantes hermanas (${siblings.slice(0, 3).map((s) => s.split('/').pop()).join(', ')}), multiplicando las chances de editar el archivo equivocado.` : 'Su sufijo delata el clásico miedo universal a borrar código antiguo.'} ` +
          `Una limpieza con git rm devolverá la paz al directorio.`,
        files: hauntedFiles,
        excerpt: `Archivos fantasma: ${hauntedFiles.join(', ')}. Clúster detectado (${siblings.length}): ${siblings.slice(0, 6).join(', ')}.`,
        relatedCommits: related.map((c) => toRelatedCommit(c, repo)),
        metrics: {
          hauntedFilesCount: hauntedFiles.length,
          siblingClusterSize: siblings.length,
          patternsMatchedCount: entry.patternIds.size,
        },
        tags: ['copia-fantasma', 'higiene-archivos', ...entry.patternIds],
      }),
    );
  }

  return exhibits;
}

// ---------------------------------------------------------------------------
// Wing IV: madrugada-panico («Madrugada de Pánico»)
// ---------------------------------------------------------------------------

const PANIC_KEYWORDS = Object.freeze([
  'urgente',
  'prod',
  'produccion',
  'producción',
  'production',
  'help',
  'por dios',
  'no funciona',
  'wtf',
  'crash',
  'deploy',
  'hotfix',
  'ayuda',
  'socorro',
  'sueno',
  'sueño',
  'aaa',
  'rompio',
  'rompió',
  'panico',
  'pánico',
  'emergencia',
  'broken',
  'roto',
  'caido',
  'caído',
]);

function findPanicKeywords(message) {
  const lower = String(message || '').toLowerCase();
  const hits = [];
  for (const kw of PANIC_KEYWORDS) {
    if (lower.includes(kw)) hits.push(kw);
  }
  return hits;
}

function detectMadrugadaPanico(commits, repo) {
  const exhibits = [];

  for (const commit of commits) {
    const clock = parseLocalClock(commit.date);
    if (!clock) continue;

    // Strict local clock window: 01:00 through 05:30 inclusive
    const inNightWindow = (clock.hour >= 1 && clock.hour <= 4) || (clock.hour === 5 && clock.minute <= 30);
    if (!inNightWindow) continue;

    const minsOfDay = clock.hour * 60 + clock.minute;
    const inPeakWindow = minsOfDay >= 150 && minsOfDay <= 285; // 02:30 - 04:45
    const panicHits = findPanicKeywords(commit.message);
    const totalLines = commit.additions + commit.deletions;

    const score = clampScore(
      52 +
        (inPeakWindow ? 18 : 6) +
        Math.min(20, panicHits.length * 8) +
        (totalLines >= 100 ? 8 : 0),
    );
    const severity =
      (inPeakWindow && panicHits.length > 0) || score >= 75 ? SEVERITIES.HIGH : SEVERITIES.MEDIUM;

    const safeSubj = redactText(commit.subject || '(sin mensaje)');
    exhibits.push(
      finalizeExhibit({
        wing: 'madrugada-panico',
        repo,
        commit,
        title: `Commit nocturno a las ${clock.hhmm} (${clock.offset})`,
        subtitle:
          panicHits.length > 0
            ? `Señales de pánico detectadas (${panicHits.slice(0, 3).join(', ')}) en plena madrugada`
            : `Enviado a las ${clock.hhmm} hora local mientras la ciudad dormía`,
        severity,
        shameScore: score,
        curatorNote:
          `A las ${clock.hhmm} hora local (${clock.offset}), ${redactText(commit.author)} envió «${safeSubj.slice(0, 64)}» al repositorio ${redactText(repo)}. ` +
          `${panicHits.length > 0 ? `Las palabras clave de urgencia (${panicHits.slice(0, 3).join(', ')}) confirman el pulso acelerado del momento.` : 'La hora habla por sí sola: el café llevaba horas haciendo horas extras.'} ` +
          `Ningún refactor memorable comenzó entre la una y las cinco y media de la mañana.`,
        files: commit.files.map((f) => f.path),
        excerpt: `Hora local del autor: ${clock.hhmm} (${clock.offset}) el ${clock.date}. Mensaje: «${safeSubj}».`,
        metrics: {
          localHour: clock.hour,
          localMinute: clock.minute,
          localTime: clock.hhmm,
          timezoneOffset: clock.offset,
          panicKeywordCount: panicHits.length,
          totalLines,
        },
        tags: ['madrugada', 'nocturno', ...(panicHits.length > 0 ? ['panico'] : [])],
      }),
    );
  }

  return exhibits;
}

// ---------------------------------------------------------------------------
// Wing V: borrar-y-pegar («El Día que Borraste y Volviste a Pegar»)
// ---------------------------------------------------------------------------

function stripOuterQuotes(value) {
  let s = String(value || '').trim();
  let prev = '';
  while (prev !== s) {
    prev = s;
    s = s
      .replace(/^\\["']/, '')
      .replace(/\\["']$/, '')
      .replace(/^["']/, '')
      .replace(/["']$/, '')
      .trim();
  }
  return s;
}

function extractRevertTarget(subject) {
  const cleaned = stripOuterQuotes(subject);
  const m = cleaned.match(/^Revert\s+(.+)$/i);
  return m ? stripOuterQuotes(m[1]) : null;
}

function detectBorrarYPegar(commits, repo) {
  const ordered = sortCommitsChronologically(commits);
  const exhibits = [];
  const usedPairs = new Set();

  const pairKey = (shaA, shaB) => `${shaA}->${shaB}`;

  // Pattern A: Revert followed by Revert of Revert (or re-applying same subject)
  const reverts = [];
  for (const commit of ordered) {
    const target = extractRevertTarget(commit.subject);
    if (target) {
      const innerTarget = extractRevertTarget(target);
      if (innerTarget) {
        // Commit is `Revert "Revert ..."` -> find matching first revert
        const prevRevert = [...reverts]
          .reverse()
          .find((r) => r.target.toLowerCase() === innerTarget.toLowerCase() || r.commit.subject.toLowerCase() === target.toLowerCase());
        const commitA = prevRevert ? prevRevert.commit : commit;
        const key = pairKey(commitA.sha, commit.sha);
        if (!usedPairs.has(key)) {
          usedPairs.add(key);
          const elapsed = minutesBetween(commitA.date, commit.date);
          const score = clampScore(74 + (elapsed <= 120 ? 12 : 4));
          const files = [
            ...new Set([...commitA.files.map((f) => f.path), ...commit.files.map((f) => f.path)]),
          ];
          exhibits.push(
            finalizeExhibit({
              wing: 'borrar-y-pegar',
              repo,
              commit,
              qualifier: 'revert-doble',
              title: 'Doble pirueta: Revert de un Revert',
              subtitle: `Ida y vuelta sobre «${redactText(innerTarget).slice(0, 48)}» en ${elapsed} min`,
              severity: SEVERITIES.HIGH,
              shameScore: score,
              curatorNote:
                `El péndulo clásico de producción: primero se revirtió «${redactText(innerTarget)}» en ${commitA.shortSha}, ` +
                `y ${elapsed > 0 ? `${elapsed} minutos después` : 'al instante'} se revirtió el propio revert en ${commit.shortSha}. ` +
                `Una coreografía digna de trapecistas que una rama de preview habría evitado por completo.`,
              files,
              excerpt: `Par detectado: ${commitA.shortSha} («${redactText(commitA.subject)}») → ${commit.shortSha} («${redactText(commit.subject)}»).`,
              relatedCommits: [toRelatedCommit(commitA, repo), toRelatedCommit(commit, repo)],
              metrics: {
                pattern: 'revert-de-revert',
                elapsedMinutes: elapsed,
                resurrectedFilesCount: files.length,
                deletedLines: commitA.deletions,
                readdedLines: commit.additions,
              },
              tags: ['revert', 'doble-revert', 'pendulo'],
            }),
          );
        }
      } else {
        reverts.push({ commit, target });
      }
      continue;
    }

    // Re-applying exact same subject after a revert
    const reapplyMatch = commit.subject.trim().match(/^Reapply\s+["']?(.+?)["']?$/i);
    const candidateSubject = reapplyMatch ? reapplyMatch[1].trim() : commit.subject.trim();
    const matchedRevert = [...reverts]
      .reverse()
      .find((r) => r.target.toLowerCase() === candidateSubject.toLowerCase());
    if (matchedRevert) {
      const commitA = matchedRevert.commit;
      const key = pairKey(commitA.sha, commit.sha);
      if (!usedPairs.has(key)) {
        usedPairs.add(key);
        const elapsed = minutesBetween(commitA.date, commit.date);
        const score = clampScore(70 + (elapsed <= 120 ? 10 : 4));
        const files = [...new Set([...commitA.files.map((f) => f.path), ...commit.files.map((f) => f.path)])];
        exhibits.push(
          finalizeExhibit({
            wing: 'borrar-y-pegar',
            repo,
            commit,
            qualifier: 'reapply',
            title: 'Revertido y vuelto a aplicar',
            subtitle: `«${redactText(candidateSubject).slice(0, 48)}» regresó tras ${elapsed} min`,
            severity: score >= 72 ? SEVERITIES.HIGH : SEVERITIES.MEDIUM,
            shameScore: score,
            curatorNote:
              `Lo que ${commitA.shortSha} sacó del escenario, ${commit.shortSha} lo volvió a invitar` +
              `${elapsed > 0 ? ` ${elapsed} minutos después` : ''}. ` +
              `Este vaivén dificulta seguir la pista de qué versión sobrevivió en git blame.`,
            files,
            excerpt: `Revert seguido de reaplicación: ${commitA.shortSha} → ${commit.shortSha}.`,
            relatedCommits: [toRelatedCommit(commitA, repo), toRelatedCommit(commit, repo)],
            metrics: {
              pattern: 'revert-de-revert',
              elapsedMinutes: elapsed,
              resurrectedFilesCount: files.length,
              deletedLines: commitA.deletions,
              readdedLines: commit.additions,
            },
            tags: ['revert', 'reapply', 'pendulo'],
          }),
        );
      }
    }
  }

  // Pattern B: File removed in commit A and re-added in commit B
  const deletedFiles = new Map(); // path -> commitA
  const resurrectedPairs = new Map(); // pairKey -> { commitA, commitB, files: [] }

  for (const commit of ordered) {
    for (const file of commit.files) {
      if (file.status === 'removed') {
        deletedFiles.set(file.path, commit);
      } else if (file.status === 'added' && deletedFiles.has(file.path)) {
        const commitA = deletedFiles.get(file.path);
        if (commitA.sha !== commit.sha) {
          const key = pairKey(commitA.sha, commit.sha);
          if (!resurrectedPairs.has(key)) {
            resurrectedPairs.set(key, { commitA, commitB: commit, files: [] });
          }
          resurrectedPairs.get(key).files.push(file.path);
        }
        deletedFiles.delete(file.path);
      }
    }
  }

  for (const [key, pair] of resurrectedPairs.entries()) {
    if (usedPairs.has(key)) continue;
    usedPairs.add(key);
    const { commitA, commitB, files } = pair;
    const elapsed = minutesBetween(commitA.date, commitB.date);
    const score = clampScore(64 + Math.min(18, files.length * 6) + (elapsed <= 120 ? 10 : 0));
    const severity = score >= 72 ? SEVERITIES.HIGH : SEVERITIES.MEDIUM;

    exhibits.push(
      finalizeExhibit({
        wing: 'borrar-y-pegar',
        repo,
        commit: commitB,
        qualifier: 'resucitado',
        title: `Archivo resucitado: ${files[0].split('/').pop()}`,
        subtitle: `Borrado en ${commitA.shortSha} y restaurado en ${commitB.shortSha} (${elapsed} min después)`,
        severity,
        shameScore: score,
        curatorNote:
          `Se pronunció su despedida oficial en ${commitA.shortSha}, pero ${files.length === 1 ? `«${files[0]}»` : `${files.length} archivos`} ` +
          `resucitaron en ${commitB.shortSha}${elapsed > 0 ? ` tras solo ${elapsed} minutos` : ''}. ` +
          `Borrar sin pruebas de humo suele terminar en una operación de rescate de emergencia.`,
        files,
        excerpt: `Borrado en ${commitA.shortSha} («${redactText(commitA.subject)}») y re-agregado en ${commitB.shortSha} («${redactText(commitB.subject)}»): ${files.join(', ')}.`,
        relatedCommits: [toRelatedCommit(commitA, repo), toRelatedCommit(commitB, repo)],
        metrics: {
          pattern: 'archivo-resucitado',
          elapsedMinutes: elapsed,
          resurrectedFilesCount: files.length,
          deletedLines: commitA.deletions,
          readdedLines: commitB.additions,
        },
        tags: ['archivo-resucitado', 'borrar-y-pegar'],
      }),
    );
  }

  // Pattern C: Massive deletion (>=120 & > 2x additions) followed within 3 commits by massive re-addition (>=120) on overlapping files
  for (let i = 0; i < ordered.length; i += 1) {
    const commitA = ordered[i];
    if (commitA.isMerge) continue;
    if (!(commitA.deletions >= 120 && commitA.deletions > commitA.additions * 2)) continue;

    const filesA = new Set(commitA.files.map((f) => f.path));
    if (filesA.size === 0) continue;

    const limit = Math.min(ordered.length - 1, i + 3);
    for (let j = i + 1; j <= limit; j += 1) {
      const commitB = ordered[j];
      if (commitB.isMerge) continue;
      if (commitB.additions < 120) continue;

      const overlap = commitB.files.map((f) => f.path).filter((p) => filesA.has(p));
      if (overlap.length === 0) continue;

      const key = pairKey(commitA.sha, commitB.sha);
      if (usedPairs.has(key)) continue;
      usedPairs.add(key);

      const elapsed = minutesBetween(commitA.date, commitB.date);
      const score = clampScore(68 + Math.min(18, (commitA.deletions + commitB.additions) / 40) + (elapsed <= 120 ? 8 : 0));
      const severity = score >= 72 ? SEVERITIES.HIGH : SEVERITIES.MEDIUM;

      exhibits.push(
        finalizeExhibit({
          wing: 'borrar-y-pegar',
          repo,
          commit: commitB,
          qualifier: 'masivo',
          title: `Demolición y reconstrucción (-${commitA.deletions} / +${commitB.additions})`,
          subtitle: `${overlap.length} archivo(s) demolidos en ${commitA.shortSha} y restaurados ${j - i} commit(s) después`,
          severity,
          shameScore: score,
          curatorNote:
            `En ${commitA.shortSha} desaparecieron ${commitA.deletions} líneas de ${overlap[0]}, y apenas ${j - i} commit(s) más tarde ` +
            `${commitB.shortSha} volvió a insertar ${commitB.additions} líneas sobre los mismos archivos. ` +
            `Un efecto acordeón memorable que demuestra por qué los feature flags vencen a la tijera impulsiva.`,
          files: overlap,
          excerpt: `Demolición ${commitA.shortSha} (-${commitA.deletions}/+${commitA.additions}) → Reconstrucción ${commitB.shortSha} (+${commitB.additions}/-${commitB.deletions}) en ${overlap.join(', ')}.`,
          relatedCommits: [toRelatedCommit(commitA, repo), toRelatedCommit(commitB, repo)],
          metrics: {
            pattern: 'borrado-y-reagregado-masivo',
            elapsedMinutes: elapsed,
            resurrectedFilesCount: overlap.length,
            deletedLines: commitA.deletions,
            readdedLines: commitB.additions,
          },
          tags: ['borrado-masivo', 'restauracion', 'pendulo'],
        }),
      );
      break;
    }
  }

  return exhibits;
}

// ---------------------------------------------------------------------------
// Wing VI: boveda-censurada («La Bóveda Censurada»)
// ---------------------------------------------------------------------------

function extractScannablePatchText(patch) {
  if (typeof patch !== 'string' || !patch) return '';
  const lines = patch.split(/\r?\n/);
  const looksLikeUnifiedDiff = lines.some((l) => /^@@\s/.test(l) || /^[+-][^+-]/.test(l));
  if (!looksLikeUnifiedDiff) return patch;

  // Exclude pure removal lines (`-...`) so commits deleting old secrets are not accused of introducing them
  return lines
    .filter((l) => !(l.startsWith('-') && !l.startsWith('---')))
    .join('\n');
}

function detectBovedaCensurada(commits, repo) {
  const exhibits = [];

  for (const commit of commits) {
    const sensitiveFiles = [];
    const textFindings = [];

    for (const file of commit.files) {
      if (file.status !== 'removed') {
        const fileHit = scanSensitiveFilename(file.path);
        if (fileHit) sensitiveFiles.push(fileHit);
      }
      if (file.patch) {
        const scannable = extractScannablePatchText(file.patch);
        const hits = scanSecretsInText(scannable, file.path);
        textFindings.push(...hits);
      }
    }

    const msgHits = scanSecretsInText(commit.message, null);
    textFindings.push(...msgHits);

    if (sensitiveFiles.length === 0 && textFindings.length === 0) continue;

    const uniqueRuleLabels = [
      ...new Set([...textFindings.map((f) => f.label), ...sensitiveFiles.map((f) => f.label)]),
    ];
    const affectedFiles = [
      ...new Set([
        ...sensitiveFiles.map((f) => f.filePath),
        ...textFindings.map((f) => f.filePath).filter(Boolean),
        ...commit.files.map((f) => f.path),
      ]),
    ];

    const summaryParts = [];
    if (textFindings.length > 0) {
      const secretLabels = [...new Set(textFindings.map((f) => f.label))].join(', ');
      summaryParts.push(
        `${textFindings.length} secreto(s) censurado(s) (${secretLabels})`,
      );
    }
    if (sensitiveFiles.length > 0) {
      summaryParts.push(
        `${sensitiveFiles.length} archivo(s) sensible(s) (${sensitiveFiles.map((f) => f.filePath).join(', ')})`,
      );
    }
    const redactionSummary = summaryParts.join(' y ');

    const excerptLines = [];
    for (const sf of sensitiveFiles.slice(0, 4)) {
      excerptLines.push(`[ARCHIVO SENSIBLE] ${sf.filePath} — ${sf.label}`);
    }
    for (const tf of textFindings.slice(0, 6)) {
      const loc = tf.filePath ? `${tf.filePath}:${tf.line}` : `mensaje:${tf.line}`;
      excerptLines.push(`[${loc}] ${tf.redactedLine}`);
    }

    const score = clampScore(82 + textFindings.length * 6 + sensitiveFiles.length * 5);

    exhibits.push(
      finalizeExhibit({
        wing: 'boveda-censurada',
        repo,
        commit,
        title:
          sensitiveFiles.length > 0
            ? `Bóveda sellada: ${sensitiveFiles[0].filePath}`
            : `Bóveda sellada: ${uniqueRuleLabels[0] || 'Credencial expuesta'}`,
        subtitle: `Censurado en origen · ${redactionSummary}`,
        severity: SEVERITIES.CRITICAL,
        shameScore: score,
        curatorNote:
          `Esta pieza descansa bajo vidrio blindado y cinta clasificada. En el commit ${commit.shortSha} se detectaron ${redactionSummary}. ` +
          `El Museo jamás almacena, renderiza ni narra valores reales: todo secreto fue reemplazado antes de tocar el catálogo. ` +
          `Rota las credenciales expuestas hoy mismo y purga el historial de Git.`,
        files: affectedFiles,
        excerpt: excerptLines.join('\n'),
        redacted: true,
        redactionSummary,
        metrics: {
          secretFindingsCount: textFindings.length,
          sensitiveFilesCount: sensitiveFiles.length,
          ruleTypesCount: uniqueRuleLabels.length,
        },
        tags: [
          'seguridad',
          'censurado',
          'secretos',
          ...new Set([...textFindings.map((f) => f.ruleId), ...sensitiveFiles.map((f) => f.ruleId)]),
        ],
      }),
    );
  }

  return exhibits;
}

// ---------------------------------------------------------------------------
// Public orchestration API
// ---------------------------------------------------------------------------

function compareExhibits(a, b) {
  const sevDiff = (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0);
  if (sevDiff !== 0) return sevDiff;
  const scoreDiff = (b.shameScore || 0) - (a.shameScore || 0);
  if (scoreDiff !== 0) return scoreDiff;
  const dateDiff = (Date.parse(b.evidence?.date) || 0) - (Date.parse(a.evidence?.date) || 0);
  if (dateDiff !== 0) return dateDiff;
  return String(a.id).localeCompare(String(b.id));
}

function assignCatalogNumbers(exhibits) {
  return exhibits.map((exhibit, index) => ({
    ...exhibit,
    catalogNumber: `CAT-${String(index + 1).padStart(2, '0')}`,
  }));
}

/**
 * Run all 6 curated vitrina detectors against a single repository record.
 * @param {{ repo: string, commits: object[], defaultBranch?: string, url?: string }} repoRecord
 * @param {object} [options]
 */
export function detectExhibitsForRepo(repoRecord, options = {}) {
  const repo = typeof repoRecord?.repo === 'string' && repoRecord.repo.trim() ? repoRecord.repo.trim() : 'local/repo';
  const rawCommits = Array.isArray(repoRecord?.commits) ? repoRecord.commits : [];
  const commits = rawCommits.map((raw) => normalizeCommit({ ...raw, repo: raw?.repo || repo }));

  const detected = [
    ...detectGranCommitUnico(commits, repo),
    ...detectFixEterno(commits, repo),
    ...detectArchivoInmortal(commits, repo),
    ...detectMadrugadaPanico(commits, repo),
    ...detectBorrarYPegar(commits, repo),
    ...detectBovedaCensurada(commits, repo),
  ];

  // Deduplicate by exhibit id keeping the higher shameScore
  const byId = new Map();
  for (const ex of detected) {
    const existing = byId.get(ex.id);
    if (!existing || ex.shameScore > existing.shameScore) {
      byId.set(ex.id, ex);
    }
  }

  let results = [...byId.values()].sort(compareExhibits);

  if (Number.isFinite(Number(options.maxPerWing)) && Number(options.maxPerWing) > 0) {
    const cap = Number(options.maxPerWing);
    const wingCounts = new Map();
    results = results.filter((ex) => {
      if (ex.wing === 'boveda-censurada') return true;
      const count = wingCounts.get(ex.wing) || 0;
      if (count >= cap) return false;
      wingCounts.set(ex.wing, count + 1);
      return true;
    });
  }

  return assignCatalogNumbers(results);
}

/**
 * Curate, deduplicate, rank, and assign sequential catalog numbers across all repositories.
 * @param {Array<{ repo: string, commits: object[], defaultBranch?: string, url?: string }>} repoRecords
 * @param {{ maxPerWingPerRepo?: number, maxExhibits?: number }} [options]
 */
export function curateMuseumExhibits(repoRecords, options = {}) {
  const records = Array.isArray(repoRecords) ? repoRecords : repoRecords ? [repoRecords] : [];
  const maxPerWingPerRepo =
    options.maxPerWingPerRepo !== undefined ? Number(options.maxPerWingPerRepo) : undefined;
  const maxExhibits = options.maxExhibits !== undefined ? Number(options.maxExhibits) : 48;

  const byId = new Map();
  for (const record of records) {
    const repoExhibits = detectExhibitsForRepo(record, {
      maxPerWing: maxPerWingPerRepo,
    });
    for (const ex of repoExhibits) {
      const existing = byId.get(ex.id);
      if (!existing || ex.shameScore > existing.shameScore) {
        byId.set(ex.id, ex);
      }
    }
  }

  let curated = [...byId.values()].sort(compareExhibits);
  if (Number.isFinite(maxExhibits) && maxExhibits > 0) {
    curated = curated.slice(0, maxExhibits);
  }

  return assignCatalogNumbers(curated);
}

export { WINGS, WING_MAP };
