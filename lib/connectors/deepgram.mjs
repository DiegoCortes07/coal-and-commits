import path from 'node:path';
import { mkdir, writeFile as fsWriteFile } from 'node:fs/promises';
import { CONNECTOR_STATUS } from '../schema.mjs';
import { buildGatewayUrl, gatewayRequest, resolveConnector } from './sprite.mjs';

const AUDIO_MAX_BYTES = 4 * 1024 * 1024;
const AUDIO_TIMEOUT_MS = 20_000;
const MODEL_RE = /^[A-Za-z0-9._-]{1,80}$/;

function safeAudioSlug(id, index) {
  const raw = typeof id === 'string' ? id : `pieza-${index + 1}`;
  const cleaned = raw
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  return cleaned || `pieza-${index + 1}`;
}

/**
 * Synthesize ~20s Spanish curatorial audioguides as MP3 files via the Sprites 2
 * Deepgram connector. Gracefully degrades when offline or when individual clips fail.
 */
export async function synthesizeAudioguides(
  exhibits = [],
  outputDir,
  { model = 'aura-2-celeste-es', discover, request = fetch, writeFile } = {},
) {
  const list = Array.isArray(exhibits) ? exhibits : [];
  const { connector, gateway } = await resolveConnector('deepgram', discover);

  if (connector.status !== CONNECTOR_STATUS.CONNECTED || !gateway) {
    return {
      connector,
      synthesized: 0,
      skipped: list.length,
      warnings: [
        `Conector Deepgram no conectado (${connector.status}); las audioguías usarán narración offline en navegador.`,
      ],
      results: [],
    };
  }

  const safeModel = typeof model === 'string' && MODEL_RE.test(model) ? model : 'aura-2-celeste-es';
  const writer = typeof writeFile === 'function' ? writeFile : fsWriteFile;
  const usesDefaultFs = typeof writeFile !== 'function';
  const audioDir = outputDir ? path.join(outputDir, 'audio') : null;
  let audioDirReady = false;

  const warnings = [];
  const results = [];
  let synthesized = 0;
  let skipped = 0;

  for (let i = 0; i < list.length; i += 1) {
    const exhibit = list[i];
    const script = typeof exhibit?.audioguide?.script === 'string' ? exhibit.audioguide.script.trim() : '';
    if (!script) {
      skipped += 1;
      warnings.push(`${exhibit?.id || `pieza-${i + 1}`}: sin guion de audioguía; omitida.`);
      continue;
    }

    const safeId = safeAudioSlug(exhibit.id, i);
    const relativeFile = `audio/${safeId}.mp3`;

    try {
      const url = buildGatewayUrl(gateway, '/v1/speak', {
        model: safeModel,
        encoding: 'mp3',
      });

      const res = await gatewayRequest(
        url,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            accept: 'audio/mpeg',
          },
          body: JSON.stringify({ text: script }),
          timeoutMs: AUDIO_TIMEOUT_MS,
          maxBytes: AUDIO_MAX_BYTES,
        },
        request,
      );

      if (!res.buffer || res.buffer.byteLength === 0) {
        throw new Error('Deepgram returned empty audio buffer.');
      }

      if (audioDir) {
        if (usesDefaultFs && !audioDirReady) {
          await mkdir(audioDir, { recursive: true });
          audioDirReady = true;
        }
        const targetPath = path.join(audioDir, `${safeId}.mp3`);
        await writer(targetPath, res.buffer);
      }

      const updatedAudioguide = {
        ...exhibit.audioguide,
        mode: 'deepgram',
        file: relativeFile,
        model: safeModel,
      };

      synthesized += 1;
      results.push({
        id: exhibit.id,
        file: relativeFile,
        bytes: res.buffer.byteLength,
        model: safeModel,
        audioguide: updatedAudioguide,
        exhibit: {
          ...exhibit,
          audioguide: updatedAudioguide,
        },
      });
    } catch {
      skipped += 1;
      warnings.push(
        `${exhibit?.id || safeId}: no se pudo sintetizar el clip MP3 en Deepgram; permanecerá en modo navegador.`,
      );
    }
  }

  return {
    connector,
    synthesized,
    skipped,
    warnings,
    results,
  };
}
