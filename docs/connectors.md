# Contrato de Conectores Sprites 2 (Zero-Trust)

Todos los conectores de red de «El Museo de los Horrores» viven en `lib/connectors/` y comparten un único guardián de seguridad en `lib/connectors/sprite.mjs`.

## Invariantes de seguridad obligatorios

1. **Descubrimiento exclusivo vía `sprite-env`**: cada proveedor (`github`, `deepgram`, `pinecone`, `box`) se resuelve ejecutando `sprite-env connectors find <provider>` con timeout de 5 s y buffer acotado a 64 KiB.
2. **Validación estricta de `gateway_base_url`**: únicamente se acepta `match === "connected"` cuya URL cumpla exactamente:
   ```text
   ^http://sprite\.internal/v1/gateway/<provider>(?:/[A-Za-z0-9_-]+)?/?$
   ```
   Se valida `url.origin === 'http://sprite.internal'` y coincidencia exacta `url.href === target` antes de quitar la barra final. Esto bloquea hosts externos, `userinfo` (`user@host`), downgrade/upgrade hacia dominios públicos y redirecciones.
3. **Bloqueo de traversal antes del parser URL**: `buildGatewayUrl` inspecciona la ruta cruda para rechazar `..`, `%2e`, `%2f` y `%5c` antes de invocar `new URL()`, evitando escapes entre conectores.
4. **Cero credenciales en el Sprite**:
   - Nunca se lee ningún token de `.env` ni de variables de entorno para los conectores de Sprites.
   - `gatewayRequest` rechaza explícitamente cualquier llamada que incluya cabeceras `Authorization` o `Proxy-Authorization`.
   - Toda la autenticación ocurre en el gateway externo de Fly.io Sprites, fuera del alcance del código del agente.
5. **Límites defensivos de transporte**: `redirect: 'error'`, timeouts por solicitud (`AbortSignal.timeout`), validación de `content-length` y corte en streaming a `8 MiB` (o `4 MiB` para clips de audio) cancelando el `ReadableStream` si se excede.

---

## Mapa de conectores

| Proveedor | Rol en el museo | Rutas usadas contra el gateway | Comportamiento si no está conectado |
| --- | --- | --- | --- |
| **`github`** | Auditoría forense de repositorios públicos propios (solo lectura) | `GET /user`, `GET /user/repos`, `GET /repos/{owner}/{repo}`, `GET .../commits`, `GET .../commits/{sha}` | `scan` falla cerrado con error claro (nunca cae a `api.github.com` ni simula datos). |
| **`deepgram`** | Síntesis de audioguías de ~20 s en español (`audio/<id>.mp3`) | `POST /v1/speak?model=aura-2-celeste-es&encoding=mp3` | Degrada limpiamente a `transcript-webspeech` (Web Speech API + guion sincronizado en el navegador). |
| **`pinecone`** | Indexación y búsqueda vectorial de piezas (sin secretos) | `POST /vectors/upsert`, `POST /query` | Degrada limpiamente al motor híbrido local BM25 + sinónimos en español (`lib/search.mjs`). |
| **`box`** | Archivo del dossier JSON curatorial con hash SHA-256 por ronda | `POST /2.0/files/content` (multipart `attributes` + `file`) | Degrada limpiamente al manifiesto local `archive/trail.json` con el mismo SHA-256 verificable. |

> **Nota sobre verificación en Sprite real:** GitHub sigue el contrato ya probado en Sprites 2 (`http://sprite.internal/v1/gateway/github`). Para Deepgram, Pinecone y Box, el catálogo y las rutas exactas expuestas en tu organización deben confirmarse en tu Sprite ejecutando `node curator.mjs probe`. Si un conector usa una variante distinta o aún no está habilitado, el curador registra su estado con transparencia en la **Sala de Trazabilidad del Sprite** y el museo continúa funcionando al 100%.

---

## Garantía *Zero-Leak* hacia conectores externos

Antes de enviar metadatos a **Pinecone**, narración a **Deepgram** o dossiers a **Box**:
- `lib/redact.mjs` reemplaza cualquier credencial detectada por `[CENSURADO · <tipo> · <n> caracteres]`.
- `lib/connectors/pinecone.mjs` usa una lista blanca estricta de campos (`wing`, `severity`, `repo`, `shortSha`, `date`, `title`, texto redactado).
- `lib/connectors/box.mjs` elimina recursivamente claves prohibidas (`rawSecret`, `accessToken`, `apiKey`, `password`, `privateKey`, etc.) y serializa únicamente metadatos de catálogo e integridad.
