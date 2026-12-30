#!/usr/bin/env node
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { curateMuseum, probeSpriteEnvironment } from './lib/curator.mjs';
import { writeMuseumBundle } from './lib/bundle.mjs';
import { startMuseumServer } from './lib/server.mjs';

export const HELP_TEXT = `El Museo de los Horrores · Agente Curador para Fly.io Hack-mas

Uso:
  node curator.mjs demo [--out DIR] [--state DIR]
      Reproduce 2 repositorios Git locales con 2 rondas nocturnas y genera el museo completo
      con las 6 vitrinas, evidencia real y secretos censurados en origen.

  node curator.mjs local <repo> [repo ...] [--out DIR] [--state DIR] [--max-commits N]
      Audita el historial commiteado de uno o más repositorios Git locales (solo lectura).

  node curator.mjs scan [--repo owner/name] [--max-repos N] [--max-commits N] [--out DIR] [--state DIR]
      Dentro de un Fly.io Sprite: conecta con el gateway de GitHub (y activa Deepgram,
      Pinecone y Box automáticamente si están conectados). Cero tokens en disco.

  node curator.mjs round [--mode scan|local|demo] [repos...] [--repo owner/name] [--state DIR] [--out DIR]
      Ejecuta una Ronda Nocturna incremental: conserva piezas previas, suma nuevos hallazgos,
      actualiza la bitácora y archiva el rastro curatorial.

  node curator.mjs probe [--json]
      Inspecciona los conectores de Sprites 2 (github, deepgram, pinecone, box) sin exponer secretos.

  node curator.mjs serve [--dir DIR] [--port 8080] [--host 127.0.0.1]
      Levanta el servidor web local del museo + API en vivo (/api/museum, /api/search, /api/rounds).

Opciones:
  --out DIR           Directorio de salida del museo generado (por defecto .museo/<modo>-XXXX).
  --state DIR         Directorio persistente para rondas nocturnas (round usa .museo/state).
  --repo OWNER/NAME   Limita scan/round a un repositorio público propio específico.
  --max-repos N       Máximo de repositorios en scan (1-25, defecto 8).
  --max-commits N     Máximo de commits por repositorio (5-200, defecto 40).
  --model MODEL       Modelo TTS de Deepgram (defecto aura-2-celeste-es).
  --namespace NS      Namespace de Pinecone (defecto museo-horrores).
  --box-folder ID     Carpeta destino de Box (defecto 0).
  --mode MODE         Modo para round: scan (defecto), local o demo.
  --dir DIR           Directorio a servir con serve (defecto directorio actual).
  --port PORT         Puerto HTTP para serve (defecto 8080, usa 0 para puerto efímero).
  --host HOST         Host de escucha para serve (defecto 127.0.0.1).
  --in-place          Permite sobrescribir --out si ya existe (útil en rondas y demo raíz).
  --json              Salida en JSON para probe.
  --help, -h          Muestra esta ayuda.`;

function parsePositiveInt(raw, name, min, max) {
  if (!/^\d+$/.test(String(raw))) {
    throw new Error(`La opción --${name} debe ser un entero entre ${min} y ${max}.`);
  }
  const value = Number(raw);
  if (value < min || value > max) {
    throw new Error(`La opción --${name} debe estar entre ${min} y ${max}.`);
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
    throw new Error(`Opción inválida: ${err.message}. Usa \`node curator.mjs --help\`.`);
  }

  const { values, positionals, tokens } = parsed;
  if (values.help || argv.length === 0) return { command: 'help' };

  const seenFlags = new Set();
  for (const token of tokens) {
    if (token.kind !== 'option') continue;
    if (seenFlags.has(token.name)) {
      throw new Error(`No repitas la opción --${token.name}.`);
    }
    seenFlags.add(token.name);
  }

  const [command, ...rest] = positionals;
  if (!['demo', 'local', 'scan', 'round', 'probe', 'serve'].includes(command)) {
    throw new Error(`Comando desconocido "${command}". Usa demo, local, scan, round, probe o serve.`);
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
    throw new Error('El comando `local` requiere al menos una ruta a un repositorio Git.');
  }
  if (command !== 'local' && command !== 'round' && rest.length > 0) {
    throw new Error(`El comando \`${command}\` no acepta argumentos posicionales adicionales.`);
  }
  if (command === 'round') {
    const roundMode = values.mode || (rest.length > 0 ? 'local' : 'scan');
    if (!['scan', 'local', 'demo'].includes(roundMode)) {
      throw new Error('En `round`, --mode debe ser scan, local o demo.');
    }
    if (roundMode === 'local' && rest.length === 0) {
      throw new Error('`round --mode local` requiere al menos una ruta a un repositorio Git.');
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
      model: values.model || 'aura-2-celeste-es',
      namespace: values.namespace || 'museo-horrores',
      boxFolderId: values['box-folder'] || '0',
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
    model: values.model || 'aura-2-celeste-es',
    namespace: values.namespace || 'museo-horrores',
    boxFolderId: values['box-folder'] || '0',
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
        `El directorio de salida ya existe: ${out}. Usa otra ruta o agrega --in-place.`,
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
    'El Museo de los Horrores · Diagnóstico de Conectores Sprites 2',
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

function formatCurateSummary(result) {
  const { report, directory } = result;
  const lines = [
    `El Museo de los Horrores · ${report.source} · ${report.stats.totalRepos} repo(s) · ${report.stats.totalCommitsAudited} commits auditados`,
    `  Piezas en exhibición : ${report.stats.totalExhibits} (${report.stats.redactedSecretsCount} secreto(s) censurado(s) en origen)`,
    `  Rondas nocturnas     : ${report.stats.totalRounds} · Recibo SHA-256: ${report.receiptSha256.slice(0, 16)}…`,
    `  Búsqueda / Audio     : ${report.provenance.searchMode} · ${report.provenance.audioMode} · Archivo: ${report.provenance.archiveMode}`,
  ];
  for (const ex of report.exhibits.slice(0, 8)) {
    lines.push(
      `  ${ex.catalogNumber} [${ex.severity.toUpperCase().padEnd(7)}] ${ex.wing.padEnd(18)} ${ex.evidence.repo}@${ex.evidence.shortSha} · ${ex.title}`,
    );
  }
  if (report.exhibits.length > 8) {
    lines.push(`  … y ${report.exhibits.length - 8} pieza(s) más en el catálogo.`);
  }
  for (const warn of report.warnings) {
    lines.push(`  Nota: ${warn}`);
  }
  lines.push(`Abrir museo: ${pathToFileURL(join(directory, 'index.html')).href}`);
  return lines.join('\n');
}

const isMain =
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

if (isMain) {
  try {
    const result = await runCli(process.argv.slice(2));
    if (result.command === 'help') {
      console.log(result.help);
    } else if (result.command === 'probe') {
      console.log(result.json ? JSON.stringify(result.probe, null, 2) : formatProbeSummary(result.probe));
    } else if (result.command === 'serve') {
      console.log(`El Museo de los Horrores abierto en ${result.url}`);
      console.log('Endpoints activos: /api/museum, /api/search, /api/exhibits/:id, /api/rounds, /api/health');
      console.log('Pulsa Ctrl+C para detener el servidor.');
    } else {
      console.log(formatCurateSummary(result));
    }
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exitCode = 1;
  }
}
