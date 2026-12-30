# El Museo de los Horrores

**Galería personal de arqueología Git para Fly.io Hack-mas.**

¿Qué pasaría si un agente personal viviera dentro de un **Fly.io Sprite**, recorriera tus repositorios públicos de GitHub usando conectores de Sprites (sin guardar ni un solo token en disco) y montara una exhibición de museo con tus commits más vergonzosos — cada uno con evidencia real, audioguía de ~20 segundos, búsqueda de piezas y una lección concreta de ingeniería?

> **No es un MVP:** es un curador completo, sin dependencias externas ni compilación (`Node.js 22+`), listo para abrir al instante en tu navegador (`index.html`), auditar tus repositorios locales (`local`), correr en rondas nocturnas dentro de un Sprite (`scan` / `round`) y servirse en vivo (`serve`).

[Guía de Fly.io Sprite](docs/sprite.md) · [Contrato de Conectores](docs/connectors.md) · [Las 6 Vitrinas y Censura](docs/curatorship.md) · [Checklist de Entrega Hack-mas](docs/submission.md)

---

## Abre el museo en 10 segundos (sin servidor ni instalaciones)

Clona o descarga este repositorio y abre [index.html](index.html) directamente en tu navegador (o ejecuta `node curator.mjs serve`). No requiere `npm install`, build ni cuentas externas para explorar la exhibición demo reproducible.

Qué puedes probar de inmediato:

1. **Recorre las 6 Vitrinas** con evidencia Git real (repositorio, SHA completo, archivo, fecha y hora local exacta).
2. **Pulsa «Visita Guiada Automática»** para encender el foco curatorial: el museo reproduce automáticamente la audioguía (~20 s) de cada pieza con subtítulos sincronizados y avanza solo.
3. **Usa el Sismógrafo Circadiano 24h (SVG)** para ver en qué horas de la madrugada nacen tus peores commits y haz clic en cualquier hora para filtrar.
4. **Inspecciona «La Bóveda Censurada»** y comprueba cómo las credenciales se detectan y tachan en origen (`[CENSURADO · ...]`) sin almacenarse, narrarse ni exhibirse jamás.
5. **Tacha acciones del Plan de Remediación** para pasar una pieza de *En exhibición* a *Absuelta*, descarga `plan-de-remediacion.md` o copia una **Placa Compartible para `@flydotio`**.
6. **Activa «Modo Suéter Feo»** en la barra superior para la edición gala navideña tejida (*Ugliest Sweater*).

---

## Las 6 Vitrinas Curatoriales

| Sala | Vitrina | Qué detecta con evidencia real | Salida de ingeniería |
| --- | --- | --- | --- |
| **I** | **El Gran Commit Único** | Commits monolíticos (muchos archivos o cientos de líneas) con mensajes vagos (`update`, `wip`, `cambios`) | Commits atómicos, `git add -p`, Conventional Commits y separación por áreas |
| **II** | **El Fix Eterno** | Rachas consecutivas de `fix`, `fix2`, `otra vez`, `ahora sí`, `typo` sobre los mismos archivos | Reproducción local, ciclo RED→GREEN, tests de regresión y pre-push hooks |
| **III** | **El Archivo que Nunca Duerme** | Nombres fantasma (`final_final_v2`, `_old`, `_backup`, `_copia`, `_definitivo`) y duplicados hermanos | Comandos `git rm` exactos y reglas `.gitignore` para reemplazar sufijos por ramas/tags |
| **IV** | **Madrugada de Pánico** | Commits entre `01:00` y `05:30` hora local del autor (preservando el offset ISO-8601 original) | Feature flags, gates de staging, políticas anti-deploy nocturno y rollback automático |
| **V** | **El Día que Borraste y Volviste a Pegar** | Ciclos `Revert` → `Revert "Revert ..."` o archivos eliminados y resucitados en commits posteriores | `git bisect`, canary deploys, protección de rama y trazabilidad de incidentes |
| **VI** | **La Bóveda Censurada** | Claves AWS, GitHub, Stripe, OpenAI/Anthropic, Slack, llaves PEM, URLs con contraseña o `.env` commiteados | **Censura total en origen**, rotación inmediata, `git filter-repo`, push protection y migración a **Sprites Connectors** |

---

## Modos del Agente Curador (`curator.mjs`)

Requiere **Node.js 22+** y **Git**. Cero paquetes `npm` en ejecución.

```sh
# 1. Regenerar la exhibición demo reproducible (2 repos Git reales en temp + 2 rondas nocturnas)
node curator.mjs demo --out . --in-place

# 2. Auditar tus propios repositorios Git locales (estrictamente solo lectura)
node curator.mjs local ../mi-proyecto ../otro-repo

# 3. Levantar el servidor vivo del museo + API REST (/api/museum, /api/search, /api/rounds, /api/health)
node curator.mjs serve --port 8080

# 4. Dentro de un Fly.io Sprite: comprobar conectores disponibles sin exponer secretos
node curator.mjs probe

# 5. Dentro de un Fly.io Sprite: escanear tus repositorios públicos de GitHub vía gateway
node curator.mjs scan --max-repos 8 --max-commits 40

# 6. Ejecutar una Ronda Nocturna incremental (acumula piezas nuevas sin duplicar y actualiza bitácora)
node curator.mjs round --mode scan --state .museo/state --out .museo/live
```

---

## Arquitectura Zero-Trust y Conectores de Sprites 2

El curador está diseñado para **Sprites 2** sin credenciales dentro del Sprite:

- **GitHub (requerido en `scan`)**: descubierto únicamente con `sprite-env connectors find github`, validado estrictamente en `http://sprite.internal/v1/gateway/github[/<connId>]`, **GET-only**, repositorios públicos propios no-fork y no-archivados, sin `Authorization` ni fallback a `api.github.com`.
- **Deepgram (opcional — Audioguías ~20 s)**: si el conector `deepgram` está conectado en el Sprite, sintetiza clips `audio/<pieza>.mp3` (`aura-2-celeste-es`). Si no está conectado, el museo degrada limpiamente a narración Web Speech API en español con subtítulos sincronizados.
- **Pinecone (opcional — Búsqueda semántica)**: si el conector `pinecone` está conectado, indexa metadatos libres de secretos y fusiona resultados vía **Reciprocal Rank Fusion (RRF)** con el motor híbrido local BM25 + sinónimos en español.
- **Box (opcional — Archivo del rastro curatorial)**: si el conector `box` está conectado, sube el dossier JSON canónico (con hash SHA-256 y cero secretos) a Box; si no, guarda el manifiesto en `archive/trail.json`.

> **Transparencia de pruebas:** Todas las reglas de seguridad, el motor forense, repos Git reales, rondas nocturnas, el servidor HTTP y los 4 conectores (con gateways Sprites 2 simulados) están verificados localmente con `node --test`. La comprobación contra conectores reales de Fly.io (`github`, `deepgram`, `pinecone`, `box`) se realiza dentro de tu Sprite siguiendo [docs/sprite.md](docs/sprite.md) con `node curator.mjs probe`.

---

## Verificación local

```sh
node --test
```

La suite nativa de Node.js verifica:
- Los 6 detectores de vitrinas (casos positivos, negativos y preservación de zona horaria local).
- Invariante *zero-leak* de censura en todos los campos serializados de cada pieza y del bundle final.
- Validación estricta de URLs del gateway Sprites 2 (bloqueo de hosts externos, `userinfo`, traversal codificado `%2e%2e`, redirecciones y cabeceras `Authorization`).
- Flujos simulados de GitHub, Deepgram, Pinecone y Box + degradación limpia offline.
- Repositorios Git reales desechables en directorio temporal, rondas nocturnas incrementales, CLI y servidor HTTP en vivo.
