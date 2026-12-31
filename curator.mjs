#!/usr/bin/env node
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { curateMuseum, probeSpriteEnvironment } from './lib/curator.mjs';
import { writeMuseumBundle } from './lib/bundle.mjs';
import { startMuseumServer } from './lib/server.mjs';
import { normalizeTimeZone } from './lib/schema.mjs';

export const HELP_TEXT = `Coal & Commits · Santa's Archive of Questionable Git History (Fly.io Hack-mas)

Usage:
  node curator.mjs demo [--out DIR] [--state DIR]
      Replays 2 reproducible local Git repositories across 2 curatorial rounds and builds
      the complete gallery with every wing, real Git evidence, and secrets redacted at ingestion.

  node curator.mjs local <repo> [repo ...] [--out DIR] [--state DIR] [--max-commits N]
      Audits committed history of one or more local Git repositories (strictly read-only).

  node curator.mjs scan [--repo owner/name] [--max-repos N] [--max-commits N] [--out DIR] [--state DIR]
      Inside a Fly.io Sprite: connects to the GitHub gateway (and automatically enables Deepgram,
      Pinecone, and Box whenever connected). Zero tokens on disk.

  node curator.mjs round [--mode scan|local|demo] [repos...] [--repo owner/name] [--state DIR] [--out DIR]
      Runs an incremental Nightly Curatorial Round: preserves prior exhibits, adds new findings,
      updates the round log, and archives the curatorial trail.

  node curator.mjs probe [--json]
      Inspects Sprites 2 connectors (github, deepgram, pinecone, box) without exposing secrets.

  node curator.mjs serve [--dir DIR] [--port 8080] [--host 127.0.0.1]
      Starts the local gallery web server + live API (/api/museum, /api/search, /api/rounds).

Options:
  --out DIR           Output directory for the generated gallery (default .museo/<mode>-XXXX).
  --state DIR         Persistent state directory for nightly rounds (round defaults to .museo/state).
  --repo OWNER/NAME   Limit scan/round to a single owned public repository.
  --max-repos N       Maximum repositories to scan (1-25, default 8).
  --max-commits N     Maximum commits per repository (5-200, default 40).
  --model MODEL       Deepgram TTS model (default aura-2-thalia-en).
  --namespace NS      Pinecone namespace (default museo-horrores).
  --box-folder ID         Target Box folder ID (default 0).
  --allow-pr-repo O/R     Authorize OWNER/REPO for autonomous Draft PRs (repeatable or comma-separated).
  --propose-pr            Open max 1 safe Draft PR on coal-commits/* for an allowlisted repo (default false).
  --timezone ZONE         IANA zone for commit hours in scan (e.g. America/Santiago; default: system zone).
  --mode MODE             Mode for round: scan (default), local, or demo.
  --dir DIR           Directory to serve with serve (default current working directory).
  --port PORT         HTTP port for serve (default 8080, use 0 for an ephemeral port).
  --host HOST         Bind host for serve (default 127.0.0.1).
  --in-place          Allow overwriting --out if it already exists (useful for rounds and root demo).
  --json              Output JSON for probe.
  --help, -h          Show this help message.`;

function parsePositiveInt(raw, name, min, max) {
  if (!/^\d+$/.test(String(raw))) {
    throw new Error(`Option --${name} must be an integer between ${min} and ${max}.`);
  }
  const value = Number(raw);
  if (value < min || value > max) {
    throw new Error(`Option --${name} must be between ${min} and ${max}.`);
  }
  return value;
}

export function parseCliArgs(argv) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      strict: true,
      allowPositionals: true,
      tokens: true,
      options: {
        out: { type: 'string' },
        state: { type: 'string' },
        repo: { type: 'string' },
        'max-repos': { type: 'string' },
        'max-commits': { type: 'string' },
        model: { type: 'string' },
        namespace: { type: 'string' },
        'box-folder': { type: 'string' },
        'allow-pr-repo': { type: 'string', multiple: true },
        'propose-pr': { type: 'boolean', default: false },
        timezone: { type: 'string' },
        mode: { type: 'string' },
        dir: { type: 'string' },
        port: { type: 'string' },
        host: { type: 'string' },
        'in-place': { type: 'boolean', default: false },
        json: { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h', default: false },
      },
    });
  } catch (err) {
    throw new Error(`Invalid option: ${err.message}. Run \`node curator.mjs --help\`.`);
  }

  const { values, positionals, tokens } = parsed;
  if (values.help || argv.length === 0) return { command: 'help' };

  const seenFlags = new Set();
  for (const token of tokens) {
    if (token.kind !== 'option') continue;
    if (token.name === 'allow-pr-repo') continue;
    if (seenFlags.has(token.name)) {
      throw new Error(`Do not repeat option --${token.name}.`);
    }
    seenFlags.add(token.name);
  }

  const allowPrRepos = [
    ...new Set(
      (values['allow-pr-repo'] || [])
        .flatMap((entry) => String(entry || '').split(','))
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
  const proposePr = Boolean(values['propose-pr']);

  const timeZone =
    values.timezone !== undefined
      ? normalizeTimeZone(values.timezone)
      : Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!timeZone) {
    throw new Error(`Unknown time zone "${values.timezone}". Use an IANA name such as America/Santiago.`);
  }

  const [command, ...rest] = positionals;
  if (!['demo', 'local', 'scan', 'round', 'probe', 'serve'].includes(command)) {
    throw new Error(`Unknown command "${command}". Use demo, local, scan, round, probe, or serve.`);
  }

  const maxRepos =
    values['max-repos'] !== undefined ? parsePositiveInt(values['max-repos'], 'max-repos', 1, 25) : 8;
  const maxCommits =
    values['max-commits'] !== undefined
      ? parsePositiveInt(values['max-commits'], 'max-commits', 5, 200)
      : 40;
  const port =
    values.port !== undefined ? parsePositiveInt(values.port, 'port', 0, 65535) : 8080;

  if (command === 'local' && rest.length === 0) {
    throw new Error('The `local` command requires at least one local Git repository path.');
  }
  if (command !== 'local' && command !== 'round' && rest.length > 0) {
    throw new Error(`The \`${command}\` command does not accept extra positional arguments.`);
  }
  if (command === 'round') {
    const roundMode = values.mode || (rest.length > 0 ? 'local' : 'scan');
    if (!['scan', 'local', 'demo'].includes(roundMode)) {
      throw new Error('In `round`, --mode must be scan, local, or demo.');
    }
    if (roundMode === 'local' && rest.length === 0) {
      throw new Error('`round --mode local` requires at least one local Git repository path.');
    }
    return {
      command: 'round',
      roundMode,
      roots: rest,
      repo: values.repo,
      maxRepos,
      maxCommits,
      out: values.out || resolve('.museo', 'live'),
      stateDir: values.state || resolve('.museo', 'state'),
      inPlace: true,
      model: values.model || 'aura-2-thalia-en',
      namespace: values.namespace || 'museo-horrores',
      boxFolderId: values['box-folder'] || '0',
      allowPrRepos,
      proposePr,
      timeZone,
    };
  }

  return {
    command,
    roots: rest,
    repo: values.repo,
    maxRepos,
    maxCommits,
    out: values.out,
    stateDir: values.state || null,
    inPlace: Boolean(values['in-place']),
    model: values.model || 'aura-2-thalia-en',
    namespace: values.namespace || 'museo-horrores',
    boxFolderId: values['box-folder'] || '0',
    allowPrRepos,
    proposePr,
    timeZone,
    dir: values.dir || process.cwd(),
    port,
    host: values.host || '127.0.0.1',
    json: Boolean(values.json),
  };
}

function resolveOutputDir(mode, out, inPlace) {
  if (out) {
    const target = resolve(out);
    if (!inPlace && existsSync(target)) {
      throw new Error(
        `Output directory already exists: ${out}. Choose another path or pass --in-place.`,
      );
    }
    mkdirSync(target, { recursive: true, mode: 0o755 });
    return target;
  }
  const base = resolve('.museo');
  mkdirSync(base, { recursive: true, mode: 0o700 });
  return mkdtempSync(join(base, `${mode}-`));
}

export async function runCli(argv, transport = {}) {
  const cfg = parseCliArgs(argv);

  if (cfg.command === 'help') {
    return { command: 'help', help: HELP_TEXT };
  }

  if (cfg.command === 'probe') {
    const probe = await probeSpriteEnvironment(transport);
    return { command: 'probe', json: cfg.json, probe };
  }

  if (cfg.command === 'serve') {
    const started = await startMuseumServer({
      dir: cfg.dir,
      host: cfg.host,
      port: cfg.port,
      pineconeTransport: transport,
    });
    return { command: 'serve', ...started };
  }

  const effectiveMode = cfg.command === 'round' ? cfg.roundMode : cfg.command;
  const outputDir = resolveOutputDir(effectiveMode, cfg.out, cfg.inPlace);
  const { report } = await curateMuseum(
    {
      mode: effectiveMode,
      roots: cfg.roots,
      repo: cfg.repo,
      maxRepos: cfg.maxRepos,
      maxCommits: cfg.maxCommits,
      stateDir: cfg.stateDir,
      audioOutputDir: outputDir,
      deepgramModel: cfg.model,
      pineconeNamespace: cfg.namespace,
      boxFolderId: cfg.boxFolderId,
      allowPrRepos: cfg.allowPrRepos,
      proposePr: cfg.proposePr,
      timeZone: cfg.timeZone,
      usePartnerConnectors: effectiveMode === 'scan',
    },
    transport,
  );

  const bundle = writeMuseumBundle(outputDir, report);
  return {
    command: cfg.command,
    mode: effectiveMode,
    directory: bundle.directory,
    bundle,
    report,
  };
}

function formatProbeSummary(probe) {
  const lines = [
    'Coal & Commits · Sprites 2 Connector Diagnostics',
    '──────────────────────────────────────────────────────────────',
  ];
  for (const item of Object.values(probe.connectors || probe)) {
    if (!item?.provider) continue;
    const gw = item.gatewayBaseUrl || '—';
    lines.push(
      `  ${item.provider.padEnd(10)} ${String(item.status).padEnd(12)} ${gw}  (${item.detail})`,
    );
  }
  return lines.join('\n');
}

function isUtcScan({ report }) {
  return report.source === 'github' && /^(?:Etc\/)?UTC$/.test(report.provenance.commitHoursTimeZone || 'UTC');
}

function formatCurateSummary(result) {
  const { report, directory } = result;
  const lines = [
    `Coal & Commits · ${report.source} · ${report.stats.totalRepos} repo(s) · ${report.stats.totalCommitsAudited} commits audited`,
    `  Exhibits on display : ${report.stats.totalExhibits} (${report.stats.redactedSecretsCount} secret(s) redacted at ingestion)`,
    `  Curatorial rounds   : ${report.stats.totalRounds} · Receipt SHA-256: ${report.receiptSha256.slice(0, 16)}…`,
    `  Search / Audio      : ${report.provenance.searchMode} · ${report.provenance.audioMode} · Archive: ${report.provenance.archiveMode}`,
  ];
  const sevLabels = { critica: 'CRITICAL', alta: 'HIGH', media: 'MEDIUM', baja: 'LOW' };
  const perWing = new Map();
  for (const ex of report.exhibits) perWing.set(ex.wing, (perWing.get(ex.wing) || 0) + 1);
  lines.push(`  By wing             : ${[...perWing].map(([w, n]) => `${w} ${n}`).join(', ')}`);
  if (isUtcScan(result)) {
    lines.push('  Note: commit hours are shown in UTC. Pass --timezone America/Santiago (or yours) to fix them.');
  }
  for (const ex of report.exhibits.slice(0, 8)) {
    const sev = (sevLabels[ex.severity] || String(ex.severity || '').toUpperCase()).padEnd(8);
    lines.push(
      `  ${ex.catalogNumber} [${sev}] ${ex.wing.padEnd(18)} ${ex.evidence.repo}@${ex.evidence.shortSha} · ${ex.title}`,
    );
  }
  if (report.exhibits.length > 8) {
    lines.push(`  … and ${report.exhibits.length - 8} more exhibit(s) in the catalog.`);
  }
  for (const warn of report.warnings) {
    lines.push(`  Note: ${warn}`);
  }
  lines.push(`Open gallery: ${pathToFileURL(join(directory, 'index.html')).href}`);
  return lines.join('\n');
}

const isMain =
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMain) {
  try {
    const result = await runCli(process.argv.slice(2));
    if (result.command === 'help') {
      console.log(result.help);
    } else if (result.command === 'probe') {
      console.log(result.json ? JSON.stringify(result.probe, null, 2) : formatProbeSummary(result.probe));
    } else if (result.command === 'serve') {
      console.log(`Coal & Commits gallery live at ${result.url}`);
      console.log('Active endpoints: /api/museum, /api/search, /api/exhibits/:id, /api/rounds, /api/health');
      console.log('Press Ctrl+C to stop the server.');
    } else {
      console.log(formatCurateSummary(result));
    }
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exitCode = 1;
  }
}
