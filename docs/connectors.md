# Sprites 2 Connector Contract (Zero-Trust)

All network connectors live under `lib/connectors/` and route through a single strict security guard in `lib/connectors/sprite.mjs`.

## Mandatory Security Invariants

1. **Exclusive `sprite-env` discovery**: each provider (`github`, `deepgram`, `pinecone`, `box`) is resolved with `execFileSync('sprite-env', ['connectors', 'find', provider])` (5s timeout, 64 KiB buffer cap, shell-free, never echoing raw stdout/stderr).
2. **Strict `gateway_base_url` validation**: accepts ONLY `match === "connected"` matching:
   ```text
   ^http://sprite\.internal/v1/gateway/<provider>(?:/[A-Za-z0-9_-]+)?/?$
   ```
   Verifies `url.origin === 'http://sprite.internal'`, empty `username`/`password`/`search`/`hash`, and exact `url.href === target` before trimming a trailing slash.
3. **Pre-parse traversal blocking**: `buildGatewayUrl` rejects `\`, `..`, `%2e`, `%2f`, `%5c`, `\r\n\0`, and `//` before `new URL()`, preventing cross-connector path escapes.
4. **Zero credentials inside the Sprite**:
   - No personal tokens are ever read from `.env` or environment variables for Sprites connectors.
   - `gatewayRequest` rejects any request containing `Authorization` or `Proxy-Authorization` headers.
5. **Defensive transport limits**: `redirect: 'error'`, per-request `AbortSignal.timeout`, declared `content-length` validation, and streamed byte limits (`8 MiB` default, `4 MiB` for audio) that cancel the reader on overflow.

---

## Connector Matrix

| Provider | Role | Gateway routes | Offline / unavailable behavior |
| --- | --- | --- | --- |
| **`github`** | Read-only forensic audit of owned public repos | `GET /user`, `/user/repos`, `/repos/{owner}/{repo}`, `.../commits`, `.../commits/{sha}` | `scan` fails closed (never falls back to `api.github.com` or demo data). |
| **`deepgram`** | ~20 s curatorial MP3 audioguides (`audio/<id>.mp3`) | `POST /v1/speak?model=aura-2-thalia-en&encoding=mp3` | Degrades cleanly to ranked neural browser voices / subtitles-only mode. |
| **`pinecone`** | Secret-free exhibit vector indexing & RRF search | `POST /vectors/upsert`, `POST /query` | Degrades cleanly to built-in BM25 + synonym engine (`lib/search.mjs`). |
| **`box`** | SHA-256 curatorial trail dossier archive per round | `GET /2.0/folders/{id}/items`, `GET /2.0/files/{id}/content`, `POST /upload/files/content`, `POST /upload/files/{id}/content` (multipart `attributes` + `file`) | Degrades cleanly to local `archive/trail.json` with identical SHA-256 hash. |

Box answers `409` when a round file already exists. The curator then uploads a new version of that file instead of dropping the round.

The public bundle never includes connection IDs, Box file IDs, or the account behind Box.

> **Live Sprite verification note:** Confirm available connectors in your Fly.io organization inside your Sprite with `node curator.mjs probe`. Any unconfigured optional partner connector degrades gracefully without blocking the gallery.
