import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { inspectLocalRepo } from './git-local.mjs';

function git(dir, args, env = {}) {
  return execFileSync('git', ['-C', dir, ...args], {
    encoding: 'utf8',
    timeout: 10_000,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'diego-dev',
      GIT_AUTHOR_EMAIL: 'diego@museo-horrores.example',
      GIT_COMMITTER_NAME: 'diego-dev',
      GIT_COMMITTER_EMAIL: 'diego@museo-horrores.example',
      ...env,
    },
  });
}

function writeRepoFile(root, relPath, content) {
  const full = join(root, relPath);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content, 'utf8');
}

function commitAt(root, isoDate, message, author = 'diego-dev') {
  git(root, ['add', '-A']);
  git(root, ['commit', '-m', message], {
    GIT_AUTHOR_NAME: author,
    GIT_COMMITTER_NAME: author,
    GIT_AUTHOR_DATE: isoDate,
    GIT_COMMITTER_DATE: isoDate,
  });
}

function buildBigFile(seed, lines) {
  const out = [`// Auto-generated demo module ${seed}`];
  for (let i = 1; i <= lines; i += 1) {
    out.push(`export const metric_${seed}_${i} = ${i * 3};`);
  }
  return out.join('\n') + '\n';
}

/**
 * Build realistic, 100% reproducible demo repositories in a temporary directory
 * using real Git commits so every SHA, file list, timestamp offset, diff stat,
 * and redacted Vault finding is genuinely produced by Git + our detectors.
 *
 * Returns two rounds of repository records so the bundled demo showcases both
 * all 6 curated vitrinas AND incremental Nightly Curatorial Rounds (`Rondas Nocturnas`).
 * Note: Synthetic demo secrets use obviously fake dummy values that are STILL
 * caught and 100% redacted by `lib/redact.mjs` before any exhibit is produced.
 */
export function buildDemoRepositories() {
  const scratchRoot = mkdtempSync(join(tmpdir(), 'museo-demo-'));
  try {
    // --- Repo 1: diego-dev/checkout-legacy (Ronda 1) ---
    const repo1Dir = join(scratchRoot, 'checkout-legacy');
    mkdirSync(repo1Dir, { recursive: true });
    git(repo1Dir, ['init', '-b', 'main']);

    // 1. Clean baseline commit
    writeRepoFile(repo1Dir, 'README.md', '# checkout-legacy\nServicio de pagos legacy.\n');
    writeRepoFile(repo1Dir, 'src/cart.js', 'export function total(items) { return items.reduce((a, b) => a + b.price, 0); }\n');
    commitAt(repo1Dir, '2026-10-08T15:10:00-03:00', 'feat(cart): initialize legacy checkout service');

    // 2. Vitrina I: El Gran Commit Único (10 files, 420+ lines, message "update")
    for (let i = 1; i <= 10; i += 1) {
      writeRepoFile(repo1Dir, `src/legacy/module_${i}.js`, buildBigFile(`m${i}`, 46));
    }
    commitAt(repo1Dir, '2026-10-14T19:22:00-03:00', 'update');

    // 3. Vitrina II: El Fix Eterno (5 consecutive fix commits touching src/cart.js)
    const fixSequence = [
      ['2026-10-21T16:04:00-03:00', 'fix', 'export function total(items) { return items.reduce((a, b) => a + (b.price || 0), 0); }\n'],
      ['2026-10-21T16:09:00-03:00', 'fix2', 'export function total(items) { return Number(items.reduce((a, b) => a + (b.price || 0), 0).toFixed(2)); }\n'],
      ['2026-10-21T16:14:00-03:00', 'otra vez', 'export function total(items = []) { return Number(items.reduce((a, b) => a + (b.price || 0), 0).toFixed(2)); }\n'],
      ['2026-10-21T16:19:00-03:00', 'ahora si', 'export function total(items = []) { return Math.max(0, Number(items.reduce((a, b) => a + (b.price || 0), 0).toFixed(2))); }\n'],
      ['2026-10-21T16:25:00-03:00', 'typo', 'export function total(items = []) { return Math.max(0, Number(items.reduce((acc, item) => acc + (item.price || 0), 0).toFixed(2))); }\n'],
    ];
    for (const [ts, msg, code] of fixSequence) {
      writeRepoFile(repo1Dir, 'src/cart.js', code);
      commitAt(repo1Dir, ts, msg);
    }

    // 4. Vitrina IV: Madrugada de Pánico (03:42 -03:00 with panic message)
    writeRepoFile(
      repo1Dir,
      'src/deploy/hotfix-gateway.js',
      'export const RETRY_LIMIT = 99;\nexport const FORCE_TIMEOUT_MS = 45000;\n',
    );
    commitAt(repo1Dir, '2026-11-06T03:42:18-03:00', 'urgente prod crash ayuda por dios funciona');

    // 5. Vitrina VI: La Bóveda Censurada (synthetic dummy credential + .env.production — ALWAYS redacted!)
    // Constructed via join so static scanners don't flag demo source code as a live credential.
    const fakeAws = ['AKIA', 'DEMO', 'MUSEO', '0000123'].join('');
    const fakeStripe = ['sk_live_', 'DemoMuseoFakeKey9988776655'].join('');
    writeRepoFile(
      repo1Dir,
      '.env.production',
      `# Configuracion produccion\nAWS_ACCESS_KEY_ID=${fakeAws}\nSTRIPE_SECRET=${fakeStripe}\nNODE_ENV=production\n`,
    );
    commitAt(repo1Dir, '2026-11-12T22:15:00-03:00', 'chore: add production env config');

    // --- Repo 2: diego-dev/landing-navidad (Ronda 2 — grows the museum overnight!) ---
    const repo2Dir = join(scratchRoot, 'landing-navidad');
    mkdirSync(repo2Dir, { recursive: true });
    git(repo2Dir, ['init', '-b', 'main']);

    writeRepoFile(repo2Dir, 'index.html', '<!doctype html><h1>Campaña Navidad</h1>\n');
    writeRepoFile(repo2Dir, 'styles/hero.css', '.hero { padding: 48px; }\n');
    commitAt(repo2Dir, '2026-12-01T11:30:00-03:00', 'feat(landing): initial holiday campaign page');

    // Vitrina III: El Archivo que Nunca Duerme (haunted sibling files!)
    writeRepoFile(repo2Dir, 'styles/hero_old.css', '.hero { padding: 24px; }\n');
    writeRepoFile(repo2Dir, 'styles/hero_final_v2.css', '.hero { padding: 36px; }\n');
    writeRepoFile(repo2Dir, 'docs/propuesta_final_final_definitivo.md', '# Propuesta final final v2\n');
    commitAt(repo2Dir, '2026-12-09T18:45:00-03:00', 'chore(assets): guardar versiones de respaldo del hero');

    // Vitrina V: El Día que Borraste y Volviste a Pegar (delete & re-add + revert of revert!)
    writeRepoFile(repo2Dir, 'src/snow-engine.js', 'export function startSnow() { return "falling"; }\n');
    commitAt(repo2Dir, '2026-12-14T14:00:00-03:00', 'feat(snow): add holiday snow engine');

    unlinkSync(join(repo2Dir, 'src/snow-engine.js'));
    commitAt(repo2Dir, '2026-12-14T14:32:00-03:00', 'Revert "feat(snow): add holiday snow engine"');

    writeRepoFile(repo2Dir, 'src/snow-engine.js', 'export function startSnow() { return "falling"; }\n');
    commitAt(repo2Dir, '2026-12-14T15:05:00-03:00', 'Revert "Revert "feat(snow): add holiday snow engine""');

    // Second late-night commit at 02:18 -03:00 for circadian variety
    writeRepoFile(repo2Dir, 'src/countdown.js', 'export const deadline = "2027-01-01T23:59:00-08:00";\n');
    commitAt(repo2Dir, '2026-12-19T02:18:40-03:00', 'hotfix deploy countdown no funciona en safari');

    const repo1 = inspectLocalRepo(repo1Dir, {
      repoSlug: 'diego-dev/checkout-legacy',
      maxCommits: 50,
    });
    const repo2 = inspectLocalRepo(repo2Dir, {
      repoSlug: 'diego-dev/landing-navidad',
      maxCommits: 50,
    });

    // Clear temp filesystem path so demo artifacts never embed local temp paths
    repo1.localPath = null;
    repo2.localPath = null;

    return {
      owner: 'diego-dev',
      round1Repos: [repo1],
      round2Repos: [repo2],
      allRepos: [repo1, repo2],
      syntheticDemoSecrets: [fakeAws, fakeStripe],
    };
  } finally {
    rmSync(scratchRoot, { recursive: true, force: true });
  }
}
