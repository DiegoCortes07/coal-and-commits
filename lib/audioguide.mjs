/**
 * ~20-second Spanish museum audioguide script composer for «El Museo de los Horrores».
 * Produces natural spoken curatorial narrations (45–68 words, ~17–24 seconds)
 * grounded in real exhibit evidence, with strict zero-leak redaction.
 */

import { parseLocalClock } from './schema.mjs';
import { redactText, scanSecretsInText } from './redact.mjs';

const MONTHS_ES = Object.freeze([
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]);

const WORDS_PER_SECOND = 2.75;

function countWords(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function formatSpokenDate(isoDate) {
  const clock = parseLocalClock(isoDate);
  if (!clock) return 'una jornada reciente';
  const [year, monthStr, dayStr] = clock.date.split('-');
  const monthIdx = Number(monthStr) - 1;
  const day = Number(dayStr);
  const monthName = MONTHS_ES[monthIdx] || 'mes desconocido';
  return `${day} de ${monthName} de ${year}`;
}

function spokenRepoName(repo) {
  const safe = redactText(String(repo || 'este repositorio')).trim();
  if (!safe) return 'este repositorio';
  const parts = safe.split('/');
  const label = parts.length > 1 ? parts[parts.length - 1] : safe;
  return label.slice(0, 36);
}

function spokenFileLabel(files, fallback = 'archivos clave') {
  if (!Array.isArray(files) || files.length === 0) return fallback;
  const first = redactText(String(files[0] || '')).trim();
  if (!first) return fallback;
  const base = first.split('/').pop() || first;
  return base.slice(0, 40);
}

function spokenSubject(subject) {
  const raw = String(subject || '').trim();
  if (!raw) return 'sin descripción';
  // If the subject contained a secret, never read the mask tokens aloud
  if (scanSecretsInText(raw).length > 0 || raw.includes('CENSURADO')) {
    return 'mensaje censurado';
  }
  const words = raw.replace(/[«»"'`]/g, '').trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 3).join(' ') || 'sin descripción';
}

function formatElapsedPhrase(elapsedMinutes) {
  const mins = Number(elapsedMinutes);
  if (!Number.isFinite(mins) || mins <= 0) return '';
  if (mins < 60) return ` en ${mins} minutos`;
  const hours = Math.round(mins / 60);
  return hours === 1 ? ' en una hora' : ` en ${hours} horas`;
}

function enforceWordBudget(script) {
  let clean = redactText(String(script || '').replace(/\s+/g, ' ').trim());
  let words = clean.split(/\s+/).filter(Boolean);

  if (words.length > 68) {
    words = words.slice(0, 66);
    clean = words.join(' ').replace(/[,:;—-]+$/, '') + '.';
  } else if (words.length < 45) {
    const padding = 'Cada pieza de este museo convierte un tropiezo real en una mejora concreta para tu equipo.';
    clean = `${clean} ${padding}`.trim();
  }

  return redactText(clean);
}

/**
 * Compose a natural ~20-second Spanish museum audioguide script for any wing.
 * @param {string} wingId
 * @param {object} exhibitDraft
 */
export function composeAudioguide(wingId, exhibitDraft = {}) {
  const evidence = exhibitDraft.evidence || {};
  const metrics = exhibitDraft.metrics || {};

  const repo = spokenRepoName(evidence.repo);
  const fecha = formatSpokenDate(evidence.date);
  const fileLabel = spokenFileLabel(evidence.files);

  let rawScript = '';

  switch (wingId) {
    case 'gran-commit-unico': {
      const filesCount = Number(metrics.filesChanged) || Math.max(1, (evidence.files || []).length);
      const totalLines = Number(metrics.totalLines) || 0;
      const subj = spokenSubject(evidence.subject);
      rawScript =
        `Bienvenidos a la vitrina de El Gran Commit Único. En ${repo}, el ${fecha}, ` +
        `un solo envío reunió ${filesCount} archivos y ${totalLines} líneas bajo un mensaje casi mudo: «${subj}». ` +
        `Cuando todo viaja en un único bloque, nadie puede revisar ni revertir sin miedo. ` +
        `Lección del curador: divide tus cambios en commits atómicos y explica siempre el porqué.`;
      break;
    }

    case 'fix-eterno': {
      const streak = Number(metrics.streakLength) || Math.max(3, (evidence.relatedCommits || []).length || 3);
      const elapsedPhrase = formatElapsedPhrase(metrics.elapsedMinutes);
      rawScript =
        `Observa esta joya de El Fix Eterno. El ${fecha}, en ${repo}, el historial encadenó ` +
        `${streak} intentos seguidos${elapsedPhrase} sobre ${fileLabel}, dejando una súplica silenciosa en cada commit. ` +
        `Usar el repositorio como compilador multiplica el ruido y esconde la causa raíz. ` +
        `Lección del curador: valida en local con pruebas rápidas y compacta tus ajustes antes de publicar.`;
      break;
    }

    case 'archivo-inmortal': {
      const clusterSize = Number(metrics.siblingClusterSize) || 1;
      const clusterPhrase =
        clusterSize >= 2
          ? `junto a ${clusterSize} variantes hermanas en el proyecto`
          : 'como copia fantasma dentro del proyecto';
      rawScript =
        `Detente ante El Archivo que Nunca Duerme. El ${fecha}, en ${repo}, apareció ${fileLabel} ` +
        `${clusterPhrase}. Git guarda cada versión desde dos mil cinco, pero el miedo a borrar ` +
        `dejó duplicados rondando la carpeta. Lección del curador: conserva una sola fuente de verdad, ` +
        `elimina los respaldos viejos y confía en el historial.`;
      break;
    }

    case 'madrugada-panico': {
      const clock = parseLocalClock(evidence.date);
      const localTime = evidence.localTime || clock?.hhmm || 'la madrugada';
      rawScript =
        `Entramos a la sala Madrugada de Pánico. El ${fecha}, a las ${localTime} hora local, ` +
        `alguien empujó cambios en ${repo} tocando ${fileLabel} mientras el resto del mundo dormía. ` +
        `El cansancio nocturno rara vez trae claridad técnica y suele multiplicar los sobresaltos. ` +
        `Lección del curador: mitiga con rollback o feature flags y deja los refactors para la luz del día.`;
      break;
    }

    case 'borrar-y-pegar': {
      const elapsedPhrase = formatElapsedPhrase(metrics.elapsedMinutes);
      const patternMap = {
        'revert-de-revert': 'revert tras revert',
        'archivo-resucitado': 'borrado y resurrección de archivos',
        'borrado-y-reagregado-masivo': 'borrado y restauración masiva',
      };
      const patternPhrase = patternMap[metrics.pattern] || 'ida y vuelta en el historial';
      rawScript =
        `Esta vitrina celebra El Día que Borraste y Volviste a Pegar. El ${fecha}, en ${repo}, ` +
        `${fileLabel} vivió un péndulo completo de ${patternPhrase}${elapsedPhrase}. ` +
        `Cuando borramos y resucitamos código sin red, el historial pierde claridad y regresan errores viejos. ` +
        `Lección del curador: prueba en ramas efímeras y valida con tests antes de revertir.`;
      break;
    }

    case 'boveda-censurada': {
      const count = Math.max(
        1,
        (Number(metrics.secretFindingsCount) || 0) + (Number(metrics.sensitiveFilesCount) || 0),
      );
      const indiciosPhrase = count === 1 ? 'un indicio sensible' : `${count} indicios sensibles`;
      rawScript =
        `Acceso restringido: estás frente a La Bóveda Censurada. El ${fecha}, en ${repo}, ` +
        `se detectaron ${indiciosPhrase} alrededor de ${fileLabel}. Por seguridad estricta, ` +
        `ningún valor real fue guardado ni se lee en esta grabación. ` +
        `Lección del curador: rota tus credenciales ahora mismo, purga el historial y activa escaneo automático antes de cada push.`;
      break;
    }

    default: {
      rawScript =
        `Bienvenido a El Museo de los Horrores. El ${fecha}, en ${repo}, el commit analizado sobre ${fileLabel} ` +
        `dejó una huella inolvidable para la posteridad técnica. Cada pieza de esta colección recuerda que el software ` +
        `se construye iterando y aprendiendo. Lección del curador: revisa el historial, añade pruebas y protege tu rama principal.`;
      break;
    }
  }

  const script = enforceWordBudget(rawScript);
  const words = countWords(script);
  const estimatedSeconds = Math.max(17, Math.min(24, Math.round(words / WORDS_PER_SECOND)));

  return {
    language: 'es',
    estimatedSeconds,
    voiceHint: 'aura-2-celeste-es',
    script,
    file: null,
    mode: 'transcript-webspeech',
  };
}
