/**
 * Complete 6-wing commit forensics and curation engine for «Coal & Commits».
 *
 * All detectors consume normalized commit records from `lib/schema.mjs`, enforce
 * zero-leak secret redaction via `lib/redact.mjs`, pair witty English plaques with
 * actionable engineering lessons (`lib/lessons.mjs`), and compose ~20s English
 * audioguide scripts (`lib/audioguide.mjs`).
 */

import { createHash } from 'node:crypto';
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

const VAULT_SEAL_SALT = 'coal-commits-vault-v1:';

/**
 * Deterministic opaque vault seal (`VAULT-SEAL-XXXXXXXX`) so public museum exhibits
 * never expose real commit SHAs or clickable links to leaked secrets.
 */
export function createVaultSeal(repo, sha) {
  const digest = createHash('sha256')
    .update(`${VAULT_SEAL_SALT}${String(repo || '').trim()}:${String(sha || '').trim()}`, 'utf8')
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();
  return `VAULT-SEAL-${digest}`;
}

function vaultShortSeal(seal) {
  const hex = String(seal || '').replace(/^VAULT-SEAL-/i, '');
  return `SEAL-${hex.slice(0, 4).toUpperCase()}`;
}

function vaultSealHex(seal) {
  return String(seal || '').replace(/^VAULT-SEAL-/i, '').toLowerCase();
}

function scrubRealShaReferences(text, realSha, seal, sealShort) {
  let out = String(text || '');
  if (!out || !realSha) return out;
  const full = String(realSha).trim();
  if (full.length >= 7) {
    out = out.split(full).join(seal);
    const short7 = full.slice(0, 7);
    if (short7.length === 7) {
      out = out.replace(new RegExp(`\\b${short7}\\b`, 'gi'), sealShort);
    }
  }
  return out;
}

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

  const isVault = wing === 'boveda-censurada';
  const seal = isVault ? createVaultSeal(repo, commit.sha) : null;
  const sealShort = seal ? vaultShortSeal(seal) : null;
  const sealHex = seal ? vaultSealHex(seal) : null;

  const rawSubject = commit.subject || '';
  let safeSubject = redactText(rawSubject);
  const rawExcerpt = excerpt || '';
  let safeExcerpt = redactText(rawExcerpt);
  const autoRedacted = safeSubject !== rawSubject || safeExcerpt !== rawExcerpt;
  const isRedacted = Boolean(redacted || autoRedacted);
  const finalRedactionSummary = isRedacted
    ? redactText(redactionSummary || 'Sensitive values automatically redacted in evidence.')
    : null;

  let finalTitle = redactText(title);
  let finalSubtitle = redactText(subtitle);
  let finalNote = redactText(curatorNote);

  if (isVault && seal && sealShort) {
    safeSubject = scrubRealShaReferences(safeSubject, commit.sha, seal, sealShort);
    safeExcerpt = scrubRealShaReferences(safeExcerpt, commit.sha, seal, sealShort);
    finalTitle = scrubRealShaReferences(finalTitle, commit.sha, seal, sealShort);
    finalSubtitle = scrubRealShaReferences(finalSubtitle, commit.sha, seal, sealShort);
    finalNote = scrubRealShaReferences(finalNote, commit.sha, seal, sealShort);
  }

  const clock = parseLocalClock(commit.date);
  const cleanFiles = [...new Set((files || []).map((f) => redactText(String(f || '').trim())).filter(Boolean))].slice(
    0,
    12,
  );

  const evidence = isVault
    ? {
        repo: redactText(repo),
        sha: seal,
        shortSha: sealShort,
        commitUrl: null,
        author: redactText(commit.author || 'author'),
        date: commit.date,
        localTime: clock ? clock.hhmm : null,
        subject: safeSubject,
        files: cleanFiles,
        excerpt: safeExcerpt,
        relatedCommits: [],
        redacted: true,
        redactionSummary: finalRedactionSummary || 'Sensitive values automatically redacted in evidence.',
        vaultSealed: true,
      }
    : {
        repo: redactText(repo),
        sha: commit.sha,
        shortSha: commit.shortSha || commit.sha.slice(0, 7),
        commitUrl: githubCommitUrl(repo, commit.sha),
        author: redactText(commit.author || 'author'),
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

  const exhibitId = isVault
    ? makeExhibitId('boveda-censurada', repo, seal, qualifier || sealHex)
    : makeExhibitId(wing, repo, commit.sha, qualifier);

  return {
    id: exhibitId,
    catalogNumber: 'CAT-00',
    wing,
    title: finalTitle,
    subtitle: finalSubtitle,
    severity: isVault ? SEVERITIES.CRITICAL : severity,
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
// Wing I: gran-commit-unico («The Grand Monolith»)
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

    const safeSubj = redactText(commit.subject || '(empty)');
    exhibits.push(
      finalizeExhibit({
        wing: 'gran-commit-unico',
        repo,
        commit,
        title: `Monolith "${safeSubj.slice(0, 24)}" across ${fileCount} files`,
        subtitle: `${totalLines} lines changed (+${commit.additions}/-${commit.deletions}) with zero context`,
        severity,
        shameScore: score,
        curatorNote:
          `A true work of brutalist engineering: ${fileCount} files and ${totalLines} lines packed behind the cryptic inscription "${safeSubj}". ` +
          `Anyone running git bisect through ${commit.shortSha} will discover the entire season finale shipped in one episode. ` +
          `We admire the nerve, though Santa prefers atomic commits next holiday.`,
        files: commit.files.map((f) => f.path),
        excerpt: `Commit ${commit.shortSha} ("${safeSubj}"): ${fileCount} files, +${commit.additions}/-${commit.deletions}. Sample: ${topFiles || 'no file breakdown'}.`,
        metrics: {
          filesChanged: fileCount,
          additions: commit.additions,
          deletions: commit.deletions,
          totalLines,
          subjectLength: commit.subject.length,
        },
        tags: ['monolith', 'vague-message', 'blast-radius'],
      }),
    );
  }

  return exhibits;
}

// ---------------------------------------------------------------------------
// Wing II: fix-eterno («The Eternal Fix»)
// ---------------------------------------------------------------------------

const FIX_RETRY_STRONG_RE =
  /(?:^again[\s!.?]*$|\b(?:fix\d*|fixed|fixes|fixing|fix\s+again|typo[s]?|otra\s+vez|ahora\s+s[ií]|arreglado|arreglar|arreglo|pls|plz|please\s+work|pls\s+work|por\s+favor|wip|oops|ups|whoops|hotfix|debug|remove\s+(?:console\.?log|log)|quitar\s+log|borrar\s+log|console\.log|try\s+again|reintento|intento\s*\d*|maybe\s+now|should\s+work|forgot|olvid[eé]|me\s+falt[oó])\b)/i;

const DESPERATION_RE =
  /(?:^again[\s!.?]*$|\b(?:otra\s+vez|ahora\s+s[ií]|pls|plz|please\s+work|pls\s+work|oops|ups|whoops|fix\d+|fix\s+again|typo|console\.log|wip|try\s+again|forgot|olvid[eé])\b)/i;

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
      .map((c) => `${c.shortSha} "${redactText(c.subject)}"`)
      .join(' → ');

    exhibits.push(
      finalizeExhibit({
        wing: 'fix-eterno',
        repo,
        commit: last,
        qualifier: `streak-${streak.length}`,
        title: `Streak of ${streak.length} consecutive fixes`,
        subtitle:
          elapsedMinutes > 0
            ? `${streak.length} retries in ${elapsedMinutes} min touching ${reportedFiles[0] || repo}`
            : `${streak.length} consecutive retries in git history`,
        severity,
        shameScore: score,
        curatorNote:
          `A choreography of optimism and grit: ${streak.length} back-to-back commits trying to tame the exact same issue` +
          `${elapsedMinutes > 0 ? ` in just ${elapsedMinutes} minutes` : ''}. ` +
          `Each subject reads a little more desperate than the last while ${reportedFiles[0] || 'the repository'} absorbed patch after patch. ` +
          `Running tests locally and squashing the branch would have spared the log a few gray hairs.`,
        files: reportedFiles,
        excerpt: `Full sequence (${streak.length} commits): ${trailSummary}.`,
        relatedCommits: streak.map((c) => toRelatedCommit(c, repo)),
        metrics: {
          streakLength: streak.length,
          elapsedMinutes,
          thrashedFilesCount: thrashedFiles.length,
          totalCommitsInStreak: streak.length,
        },
        tags: ['fix-streak', 'retries', 'history-noise'],
      }),
    );
  }

  return exhibits;
}

// ---------------------------------------------------------------------------
// Wing III: archivo-inmortal («The File That Never Sleeps»)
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
        title: `Ghost copy "${stemName}"`,
        subtitle:
          siblings.length >= 2
            ? `${hauntedFiles.length} ghost file(s) coexisting in a cluster of ${siblings.length} variants`
            : `Immortal naming pattern spotted in ${repo}`,
        severity,
        shameScore: score,
        curatorNote:
          `Git was invented in 2005 to version files without renaming them, yet "${stemName}" decided not to take chances. ` +
          `${siblings.length >= 2 ? `In the same directory, ${siblings.length} sibling variants coexist (${siblings.slice(0, 3).map((s) => s.split('/').pop()).join(', ')}), multiplying the odds of editing the wrong file.` : 'Its suffix betrays the universal developer fear of deleting old code.'} ` +
          `A clean git rm sweep will restore peace to the folder.`,
        files: hauntedFiles,
        excerpt: `Ghost files: ${hauntedFiles.join(', ')}. Detected cluster (${siblings.length}): ${siblings.slice(0, 6).join(', ')}.`,
        relatedCommits: related.map((c) => toRelatedCommit(c, repo)),
        metrics: {
          hauntedFilesCount: hauntedFiles.length,
          siblingClusterSize: siblings.length,
          patternsMatchedCount: entry.patternIds.size,
        },
        tags: ['ghost-copy', 'file-hygiene', ...entry.patternIds],
      }),
    );
  }

  return exhibits;
}

// ---------------------------------------------------------------------------
// Wing IV: madrugada-panico («3 AM Panic»)
// ---------------------------------------------------------------------------

const PANIC_KEYWORDS = Object.freeze([
  'urgent',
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
  'crashed',
  'deploy',
  'hotfix',
  'ayuda',
  'socorro',
  'sueno',
  'sueño',
  'sleepy',
  'aaa',
  'rompio',
  'rompió',
  'panic',
  'panico',
  'pánico',
  'emergency',
  'emergencia',
  'broken',
  'roto',
  'caido',
  'caído',
  'pls work',
  'please work',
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

    const safeSubj = redactText(commit.subject || '(no message)');
    exhibits.push(
      finalizeExhibit({
        wing: 'madrugada-panico',
        repo,
        commit,
        title: `Late-night commit at ${clock.hhmm} (${clock.offset})`,
        subtitle:
          panicHits.length > 0
            ? `Panic signals detected (${panicHits.slice(0, 3).join(', ')}) in the dead of night`
            : `Pushed at ${clock.hhmm} local time while the city slept`,
        severity,
        shameScore: score,
        curatorNote:
          `At ${clock.hhmm} local time (${clock.offset}), ${redactText(commit.author)} pushed "${safeSubj.slice(0, 64)}" to ${redactText(repo)}. ` +
          `${panicHits.length > 0 ? `Urgency signals (${panicHits.slice(0, 3).join(', ')}) confirm the elevated heart rate of the moment.` : 'The timestamp tells the whole story: the coffee had been working overtime for hours.'} ` +
          `No legendary refactor ever began between 01:00 and 05:30 in the morning.`,
        files: commit.files.map((f) => f.path),
        excerpt: `Author local clock: ${clock.hhmm} (${clock.offset}) on ${clock.date}. Message: "${safeSubj}".`,
        metrics: {
          localHour: clock.hour,
          localMinute: clock.minute,
          localTime: clock.hhmm,
          timezoneOffset: clock.offset,
          panicKeywordCount: panicHits.length,
          totalLines,
        },
        tags: ['late-night', '3am', ...(panicHits.length > 0 ? ['panic'] : [])],
      }),
    );
  }

  return exhibits;
}

// ---------------------------------------------------------------------------
// Wing V: borrar-y-pegar («Delete, Regret, Paste»)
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
              qualifier: 'double-revert',
              title: 'Double backflip: Revert of a Revert',
              subtitle: `Round-trip on "${redactText(innerTarget).slice(0, 48)}" in ${elapsed} min`,
              severity: SEVERITIES.HIGH,
              shameScore: score,
              curatorNote:
                `The classic production pendulum: first "${redactText(innerTarget)}" was reverted in ${commitA.shortSha}, ` +
                `and ${elapsed > 0 ? `${elapsed} minutes later` : 'almost immediately'} the revert itself was reverted in ${commit.shortSha}. ` +
                `Trapeze choreography that a preview branch would have prevented altogether.`,
              files,
              excerpt: `Detected pair: ${commitA.shortSha} ("${redactText(commitA.subject)}") → ${commit.shortSha} ("${redactText(commit.subject)}").`,
              relatedCommits: [toRelatedCommit(commitA, repo), toRelatedCommit(commit, repo)],
              metrics: {
                pattern: 'revert-de-revert',
                elapsedMinutes: elapsed,
                resurrectedFilesCount: files.length,
                deletedLines: commitA.deletions,
                readdedLines: commit.additions,
              },
              tags: ['revert', 'double-revert', 'pendulum'],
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
            title: 'Reverted and reapplied',
            subtitle: `"${redactText(candidateSubject).slice(0, 48)}" returned after ${elapsed} min`,
            severity: score >= 72 ? SEVERITIES.HIGH : SEVERITIES.MEDIUM,
            shameScore: score,
            curatorNote:
              `What ${commitA.shortSha} escorted off stage, ${commit.shortSha} invited right back` +
              `${elapsed > 0 ? ` ${elapsed} minutes later` : ''}. ` +
              `This boomerang pattern makes it painful to trace which version actually survived in git blame.`,
            files,
            excerpt: `Revert followed by re-application: ${commitA.shortSha} → ${commit.shortSha}.`,
            relatedCommits: [toRelatedCommit(commitA, repo), toRelatedCommit(commit, repo)],
            metrics: {
              pattern: 'revert-de-revert',
              elapsedMinutes: elapsed,
              resurrectedFilesCount: files.length,
              deletedLines: commitA.deletions,
              readdedLines: commit.additions,
            },
            tags: ['revert', 'reapply', 'pendulum'],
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
        qualifier: 'resurrected',
        title: `Resurrected file: ${files[0].split('/').pop()}`,
        subtitle: `Deleted in ${commitA.shortSha} and restored in ${commitB.shortSha} (${elapsed} min later)`,
        severity,
        shameScore: score,
        curatorNote:
          `Its official farewell was pronounced in ${commitA.shortSha}, yet ${files.length === 1 ? `"${files[0]}"` : `${files.length} files`} ` +
          `came back from the dead in ${commitB.shortSha}${elapsed > 0 ? ` after just ${elapsed} minutes` : ''}. ` +
          `Deleting without smoke tests usually ends in an emergency rescue mission.`,
        files,
        excerpt: `Deleted in ${commitA.shortSha} ("${redactText(commitA.subject)}") and re-added in ${commitB.shortSha} ("${redactText(commitB.subject)}"): ${files.join(', ')}.`,
        relatedCommits: [toRelatedCommit(commitA, repo), toRelatedCommit(commitB, repo)],
        metrics: {
          pattern: 'archivo-resucitado',
          elapsedMinutes: elapsed,
          resurrectedFilesCount: files.length,
          deletedLines: commitA.deletions,
          readdedLines: commitB.additions,
        },
        tags: ['resurrected-file', 'delete-regret-paste'],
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
          qualifier: 'mass-churn',
          title: `Demolition and rebuild (-${commitA.deletions} / +${commitB.additions})`,
          subtitle: `${overlap.length} file(s) gutted in ${commitA.shortSha} and restored ${j - i} commit(s) later`,
          severity,
          shameScore: score,
          curatorNote:
            `In ${commitA.shortSha}, ${commitA.deletions} lines vanished from ${overlap[0]}, and just ${j - i} commit(s) later ` +
            `${commitB.shortSha} pasted ${commitB.additions} lines right back into the same files. ` +
            `A memorable accordion maneuver proving why feature flags beat impulsive scissors.`,
          files: overlap,
          excerpt: `Demolition ${commitA.shortSha} (-${commitA.deletions}/+${commitA.additions}) → Rebuild ${commitB.shortSha} (+${commitB.additions}/-${commitB.deletions}) on ${overlap.join(', ')}.`,
          relatedCommits: [toRelatedCommit(commitA, repo), toRelatedCommit(commitB, repo)],
          metrics: {
            pattern: 'borrado-y-reagregado-masivo',
            elapsedMinutes: elapsed,
            resurrectedFilesCount: overlap.length,
            deletedLines: commitA.deletions,
            readdedLines: commitB.additions,
          },
          tags: ['mass-delete', 'restoration', 'pendulum'],
        }),
      );
      break;
    }
  }

  return exhibits;
}

// ---------------------------------------------------------------------------
// Wing VI: boveda-censurada («The Redacted Vault»)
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

function scanCommitVaultFindings(commit) {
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

  if (sensitiveFiles.length === 0 && textFindings.length === 0) return null;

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
    summaryParts.push(`${textFindings.length} secret(s) redacted (${secretLabels})`);
  }
  if (sensitiveFiles.length > 0) {
    summaryParts.push(
      `${sensitiveFiles.length} sensitive file(s) (${sensitiveFiles.map((f) => f.filePath).join(', ')})`,
    );
  }
  const redactionSummary = summaryParts.join(' and ');

  return {
    sensitiveFiles,
    textFindings,
    uniqueRuleLabels,
    affectedFiles,
    redactionSummary,
  };
}

function detectBovedaCensurada(commits, repo) {
  const exhibits = [];

  for (const commit of commits) {
    const findings = scanCommitVaultFindings(commit);
    if (!findings) continue;

    const { sensitiveFiles, textFindings, uniqueRuleLabels, affectedFiles, redactionSummary } = findings;
    const seal = createVaultSeal(repo, commit.sha);
    const sealShort = vaultShortSeal(seal);

    const excerptLines = [];
    for (const sf of sensitiveFiles.slice(0, 4)) {
      excerptLines.push(`[SENSITIVE FILE] ${sf.filePath} — ${sf.label}`);
    }
    for (const tf of textFindings.slice(0, 6)) {
      const loc = tf.filePath ? `${tf.filePath}:${tf.line}` : `message:${tf.line}`;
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
            ? `Vault sealed: ${sensitiveFiles[0].filePath}`
            : `Vault sealed: ${uniqueRuleLabels[0] || 'Exposed credential'}`,
        subtitle: `Redacted at ingestion · ${redactionSummary}`,
        severity: SEVERITIES.CRITICAL,
        shameScore: score,
        curatorNote:
          `This artifact rests behind armored glass and classified tape. Sealed record ${sealShort} triggered ${redactionSummary}. ` +
          `Coal & Commits never stores, links, renders, or speaks raw values or exposed commit SHAs: every secret was scrubbed and sealed before touching the catalog. ` +
          `Rotate exposed credentials today and scrub the Git history.`,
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
          'security',
          'redacted',
          'secrets',
          'vault-sealed',
          ...new Set([...textFindings.map((f) => f.ruleId), ...sensitiveFiles.map((f) => f.ruleId)]),
        ],
      }),
    );
  }

  return exhibits;
}

/**
 * Extract private-only Vault remediation records mapping opaque `VAULT-SEAL-*` IDs
 * back to real commit SHAs. Strictly for local `stateDir/vault-private.json` ONLY
 * (NEVER included in public MuseumReport or output bundles).
 */
export function extractPrivateVaultRecords(repoRecords) {
  const records = Array.isArray(repoRecords) ? repoRecords : repoRecords ? [repoRecords] : [];
  const bySeal = new Map();

  for (const repoRecord of records) {
    const repo =
      typeof repoRecord?.repo === 'string' && repoRecord.repo.trim()
        ? repoRecord.repo.trim()
        : 'local/repo';
    const rawCommits = Array.isArray(repoRecord?.commits) ? repoRecord.commits : [];
    const commits = rawCommits.map((raw) => normalizeCommit({ ...raw, repo: raw?.repo || repo }));

    for (const commit of commits) {
      const findings = scanCommitVaultFindings(commit);
      if (!findings) continue;
      const seal = createVaultSeal(repo, commit.sha);
      if (bySeal.has(seal)) continue;
      bySeal.set(seal, {
        seal,
        repo,
        realSha: commit.sha,
        date: commit.date,
        files: findings.affectedFiles,
        findingsSummary: redactText(findings.redactionSummary),
      });
    }
  }

  return [...bySeal.values()];
}

function sealVaultReferencesOnExhibit(exhibit, repo, vaultShas) {
  if (!vaultShas || vaultShas.size === 0) return exhibit;
  if (exhibit.wing === 'boveda-censurada') return exhibit;

  const primaryIsVault = vaultShas.has(exhibit.evidence?.sha);
  const hasVaultRelated = Array.isArray(exhibit.evidence?.relatedCommits)
    ? exhibit.evidence.relatedCommits.some((rc) => vaultShas.has(rc.sha))
    : false;

  if (!primaryIsVault && !hasVaultRelated) return exhibit;

  let next = {
    ...exhibit,
    evidence: {
      ...exhibit.evidence,
      relatedCommits: (exhibit.evidence?.relatedCommits || []).map((rc) => {
        if (!vaultShas.has(rc.sha)) return rc;
        const rcSeal = createVaultSeal(repo, rc.sha);
        return {
          ...rc,
          sha: rcSeal,
          shortSha: vaultShortSeal(rcSeal),
          commitUrl: null,
        };
      }),
    },
  };

  if (primaryIsVault) {
    const realSha = exhibit.evidence.sha;
    const seal = createVaultSeal(repo, realSha);
    const sealShort = vaultShortSeal(seal);
    const sealHex = vaultSealHex(seal);
    next.id = makeExhibitId(exhibit.wing, repo, seal, sealHex);
    next.evidence = {
      ...next.evidence,
      sha: seal,
      shortSha: sealShort,
      commitUrl: null,
      vaultSealed: true,
      subject: scrubRealShaReferences(next.evidence.subject, realSha, seal, sealShort),
      excerpt: scrubRealShaReferences(next.evidence.excerpt, realSha, seal, sealShort),
    };
    next.title = scrubRealShaReferences(next.title, realSha, seal, sealShort);
    next.subtitle = scrubRealShaReferences(next.subtitle, realSha, seal, sealShort);
    next.curatorNote = scrubRealShaReferences(next.curatorNote, realSha, seal, sealShort);
    next.lesson = buildLesson(next.wing, next.evidence, next.metrics);
    next.audioguide = composeAudioguide(next.wing, {
      title: next.title,
      subtitle: next.subtitle,
      evidence: next.evidence,
      metrics: next.metrics,
      lesson: next.lesson,
    });
  }

  return next;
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

  const vaultShas = new Set();
  for (const commit of commits) {
    if (scanCommitVaultFindings(commit)) {
      vaultShas.add(commit.sha);
    }
  }

  const detected = [
    ...detectGranCommitUnico(commits, repo),
    ...detectFixEterno(commits, repo),
    ...detectArchivoInmortal(commits, repo),
    ...detectMadrugadaPanico(commits, repo),
    ...detectBorrarYPegar(commits, repo),
    ...detectBovedaCensurada(commits, repo),
  ].map((ex) => sealVaultReferencesOnExhibit(ex, repo, vaultShas));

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
