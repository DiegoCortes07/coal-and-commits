/**
 * ~20-second English museum audioguide script composer for «Coal & Commits».
 * Produces natural spoken curatorial narrations (45–68 words, ~17–24 seconds)
 * grounded in real exhibit evidence, with strict zero-leak redaction.
 */

import { parseLocalClock } from './schema.mjs';
import { redactText, scanSecretsInText } from './redact.mjs';

const MONTHS_EN = Object.freeze([
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]);

const WORDS_PER_SECOND = 2.75;
const REDACTED_TAG_RE = /\[(?:REDACTED|CENSURADO)[^\]]*\]/gi;

function countWords(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function formatSpokenDate(isoDate) {
  const clock = parseLocalClock(isoDate);
  if (!clock) return 'a recent session';
  const [year, monthStr, dayStr] = clock.date.split('-');
  const monthIdx = Number(monthStr) - 1;
  const day = Number(dayStr);
  const monthName = MONTHS_EN[monthIdx] || 'an unknown month';
  return `${monthName} ${day}, ${year}`;
}

function spokenRepoName(repo) {
  const safe = redactText(String(repo || 'this repository'))
    .replace(REDACTED_TAG_RE, 'redacted repository')
    .trim();
  if (!safe) return 'this repository';
  const parts = safe.split('/');
  const label = parts.length > 1 ? parts[parts.length - 1] : safe;
  return label.slice(0, 36);
}

function spokenFileLabel(files, fallback = 'key files') {
  if (!Array.isArray(files) || files.length === 0) return fallback;
  const first = redactText(String(files[0] || ''))
    .replace(REDACTED_TAG_RE, 'redacted file')
    .trim();
  if (!first) return fallback;
  const base = first.split('/').pop() || first;
  return base.slice(0, 40);
}

function spokenSubject(subject) {
  const raw = String(subject || '').trim();
  if (!raw) return 'no description';
  // If the subject contained a secret, never read raw redaction tags aloud
  if (scanSecretsInText(raw).length > 0 || raw.includes('REDACTED') || raw.includes('CENSURADO')) {
    return 'redacted message';
  }
  const words = raw.replace(/[«»"'`]/g, '').trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 3).join(' ') || 'no description';
}

function formatElapsedPhrase(elapsedMinutes) {
  const mins = Number(elapsedMinutes);
  if (!Number.isFinite(mins) || mins <= 0) return '';
  if (mins === 1) return ' in 1 minute';
  if (mins < 60) return ` in ${mins} minutes`;
  const hours = Math.round(mins / 60);
  return hours === 1 ? ' in 1 hour' : ` in ${hours} hours`;
}

function enforceWordBudget(script) {
  let clean = redactText(String(script || ''))
    .replace(REDACTED_TAG_RE, 'redacted value')
    .replace(/\s+/g, ' ')
    .trim();
  let words = clean.split(/\s+/).filter(Boolean);

  if (words.length > 68) {
    words = words.slice(0, 66);
    clean = words.join(' ').replace(/[,:;—-]+$/, '') + '.';
  } else if (words.length < 45) {
    const padding =
      'Every piece in Coal and Commits turns a real engineering stumble into a concrete upgrade for your team.';
    clean = `${clean} ${padding}`.trim();
  }

  return redactText(clean).replace(REDACTED_TAG_RE, 'redacted value');
}

/**
 * Compose a natural ~20-second English museum audioguide script for any wing.
 * @param {string} wingId
 * @param {object} exhibitDraft
 */
export function composeAudioguide(wingId, exhibitDraft = {}) {
  const evidence = exhibitDraft.evidence || {};
  const metrics = exhibitDraft.metrics || {};

  const repo = spokenRepoName(evidence.repo);
  const dateStr = formatSpokenDate(evidence.date);
  const fileLabel = spokenFileLabel(evidence.files);

  let rawScript = '';

  switch (wingId) {
    case 'gran-commit-unico': {
      const filesCount = Number(metrics.filesChanged) || Math.max(1, (evidence.files || []).length);
      const totalLines = Number(metrics.totalLines) || 0;
      const subj = spokenSubject(evidence.subject);
      rawScript =
        `Welcome to The Grand Monolith wing. In ${repo}, on ${dateStr}, ` +
        `a single push bundled ${filesCount} files and ${totalLines} lines under a nearly silent message: "${subj}". ` +
        `When everything ships in one giant block, nobody can review or revert without holding their breath. ` +
        `Curator's lesson: split work into atomic commits and always explain the why.`;
      break;
    }

    case 'fix-eterno': {
      const streak = Number(metrics.streakLength) || Math.max(3, (evidence.relatedCommits || []).length || 3);
      const elapsedPhrase = formatElapsedPhrase(metrics.elapsedMinutes);
      rawScript =
        `Step up to The Eternal Fix. On ${dateStr}, in ${repo}, the log chained ` +
        `${streak} consecutive retries${elapsedPhrase} touching ${fileLabel}, turning commit messages into a live cry for help. ` +
        `Treating your remote repository like a compiler floods the history and buries the root cause. ` +
        `Curator's lesson: run fast tests locally and squash your trials before you push.`;
      break;
    }

    case 'archivo-inmortal': {
      const clusterSize = Number(metrics.siblingClusterSize) || 1;
      const clusterPhrase =
        clusterSize >= 2
          ? `alongside ${clusterSize} sibling variants in the project`
          : 'as a ghost copy inside the project';
      rawScript =
        `Pause before The File That Never Sleeps. On ${dateStr}, in ${repo}, ${fileLabel} appeared ` +
        `${clusterPhrase}. Git has preserved every revision since two thousand five, yet the fear of deleting ` +
        `old code left duplicates haunting the folder. Curator's lesson: keep one source of truth, ` +
        `remove stale backups, and trust your version history.`;
      break;
    }

    case 'madrugada-panico': {
      const clock = parseLocalClock(evidence.date);
      const localTime = evidence.localTime || clock?.hhmm || 'the small hours';
      rawScript =
        `Welcome to the 3 AM Panic wing. On ${dateStr}, at ${localTime} local time, ` +
        `someone pushed changes to ${repo} touching ${fileLabel} while the rest of the city slept. ` +
        `Late-night fatigue rarely delivers architectural clarity and almost always invites surprise regressions. ` +
        `Curator's lesson: mitigate incidents with rollbacks or feature flags, and save refactors for daylight.`;
      break;
    }

    case 'borrar-y-pegar': {
      const elapsedPhrase = formatElapsedPhrase(metrics.elapsedMinutes);
      const patternMap = {
        'revert-de-revert': 'revert after revert',
        'archivo-resucitado': 'file deletion and resurrection',
        'borrado-y-reagregado-masivo': 'mass deletion and restoration',
      };
      const patternPhrase = patternMap[metrics.pattern] || 'back-and-forth history churn';
      rawScript =
        `This display case celebrates Delete, Regret, Paste. On ${dateStr}, in ${repo}, ` +
        `${fileLabel} swung through a full pendulum of ${patternPhrase}${elapsedPhrase}. ` +
        `When we delete and resurrect code without a safety net, history loses clarity and old bugs sneak back in. ` +
        `Curator's lesson: test on short-lived branches and run smoke tests before reverting.`;
      break;
    }

    case 'boveda-censurada': {
      const count = Math.max(
        1,
        (Number(metrics.secretFindingsCount) || 0) + (Number(metrics.sensitiveFilesCount) || 0),
      );
      const findingsPhrase = count === 1 ? 'one sensitive finding' : `${count} sensitive findings`;
      rawScript =
        `Restricted access: you are standing before The Redacted Vault. ` +
        `Our curator flagged ${findingsPhrase} and sealed the rest: the repository, the date, and the file stay off this label. ` +
        `No raw value was ever stored or spoken in this recording. ` +
        `Curator's lesson: rotate exposed credentials immediately, scrub your Git history, and enable secret scanning before every push.`;
      break;
    }

    case 'mensaje-criptico': {
      const subj = spokenSubject(evidence.subject);
      rawScript =
        `Lean in closely at The Cryptic Whisper. On ${dateStr}, in ${repo}, ` +
        `a commit slipped into history carrying only the mysterious inscription "${subj}". ` +
        `Six months from now, whoever runs git blame will need a crystal ball to guess what changed and why. ` +
        `Curator's lesson: spend ten extra seconds writing an imperative subject and one line of context.`;
      break;
    }

    case 'fin-de-semana': {
      const clock = parseLocalClock(evidence.date);
      const localTime = evidence.localTime || clock?.hhmm || 'off hours';
      const dayLabel = metrics.dayLabel || 'the weekend';
      rawScript =
        `Welcome to the Friday and Weekend Push wing. On ${dateStr}, at ${localTime} on ${dayLabel}, ` +
        `changes landed in ${repo} touching ${fileLabel} while everyone else closed their laptops. ` +
        `Shipping right before time off turns tiny surprises into weekend fire drills. ` +
        `Curator's lesson: pair off-hours pushes with automated smoke tests, feature flags, and instant rollback paths.`;
      break;
    }

    case 'gran-purga': {
      const deletions = Number(metrics.deletions) || 40;
      rawScript =
        `Behold The Great Purge. On ${dateStr}, in ${repo}, ` +
        `a single bold sweep erased ${deletions} lines around ${fileLabel}, trimming far more code than it added. ` +
        `Deleting dead code is healthy, yet sweeping purges without a safety net can silently break forgotten callers. ` +
        `Curator's lesson: run a clean reference audit and smoke test suite before celebrating a giant red diff.`;
      break;
    }

    case 'avalancha-deps': {
      const totalLines = Number(metrics.totalLines) || 100;
      rawScript =
        `Step carefully around the Dependency Avalanche. On ${dateStr}, in ${repo}, ` +
        `updating ${fileLabel} triggered ${totalLines} changed lines across packages and lockfiles. ` +
        `Mixing dependency upgrades with feature code hides supply-chain surprises inside noisy diffs. ` +
        `Curator's lesson: isolate dependency bumps in dedicated pull requests with automated audit checks and lockfile verification.`;
      break;
    }

    case 'espejismo-docs': {
      const docsCount = Number(metrics.docsStreak) || 1;
      const docsPhrase = docsCount >= 2 ? `${docsCount} back-to-back documentation tweaks` : 'a dedicated documentation polish';
      rawScript =
        `Pause at The README Mirage. On ${dateStr}, in ${repo}, ` +
        `${docsPhrase} centered on ${fileLabel}, proving that formatting badges and typos can be strangely addictive. ` +
        `Clear docs are golden, though rapid micro-edits clutter commit logs unnecessarily. ` +
        `Curator's lesson: preview Markdown locally, lint prose automatically, and bundle minor doc tweaks into one tidy commit.`;
      break;
    }

    case 'reliquia-genesis': {
      const sprintCount = Number(metrics.sameDayCommits) || 1;
      const storyPhrase =
        sprintCount >= 3
          ? `a spirited burst of ${sprintCount} commits in a single day`
          : `an archaeological milestone commit preserved in the archive`;
      rawScript =
        `Welcome to The Genesis Relic. On ${dateStr}, in ${repo}, ` +
        `our curator uncovered ${storyPhrase} touching ${fileLabel}. ` +
        `Every memorable codebase begins with humble sparks and sudden bursts of momentum. ` +
        `Curator's lesson: tag major milestones, document early architecture choices, and keep your future self in the loop.`;
      break;
    }

    default: {
      rawScript =
        `Welcome to Coal and Commits. On ${dateStr}, in ${repo}, the commit touching ${fileLabel} ` +
        `left an unforgettable mark on engineering folklore. Every piece in this collection proves that good software ` +
        `is built by iterating, reflecting, and learning. Curator's lesson: inspect your history, add regression tests, and keep your main branch protected.`;
      break;
    }
  }

  const script = enforceWordBudget(rawScript);
  const words = countWords(script);
  const estimatedSeconds = Math.max(17, Math.min(24, Math.round(words / WORDS_PER_SECOND)));

  return {
    language: 'en',
    estimatedSeconds,
    voiceHint: 'aura-2-thalia-en',
    script,
    file: null,
    mode: 'transcript-webspeech',
  };
}
