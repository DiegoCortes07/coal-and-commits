# Checklist de Entrega — Fly.io Hack-mas

**Fecha límite:** 1 de enero de 2027, 23:59 hora del Pacífico (2 de enero de 2027, 04:59 en Santiago).

## Requisitos del hackatón

- [x] **Agente personal diseñado para Fly.io Sprite** (`curator.mjs`, arquitectura Node.js 22+ sin dependencias, despliegue por `git archive`).
- [x] **Uso de al menos un conector de Sprites 2** (`lib/connectors/github.mjs` con validación estricta de `http://sprite.internal/v1/gateway/github`, cero credenciales en el Sprite) + adaptadores listos para **Deepgram**, **Pinecone** y **Box** con herramienta `node curator.mjs probe`.
- [x] **Proyecto completo y pulido (no MVP)**: 6 vitrinas forenses, censura *zero-leak*, audioguías (~20 s), búsqueda híbrida, rondas nocturnas persistentes, servidor en vivo y galería web con Visita Guiada Automática, Sismógrafo 24h SVG, Absolución Interactiva + exportación `.md`, Sala de Trazabilidad del Sprite, Placa Compartible y Modo Suéter Feo.
- [ ] **Ejecución en vivo en tu Fly.io Sprite** (pendiente del dueño): seguir [docs/sprite.md](sprite.md) pasos 1–5 (`probe` + `scan` + `round`).
- [ ] **Repositorio público en GitHub** (pendiente del dueño al integrar y hacer push).
- [ ] **Demo pública navegable** (pendiente del dueño: desplegar con `node curator.mjs serve` en Fly.io o publicar el bundle estático generado).
- [ ] **Post corto etiquetando `@flydotio` + formulario de entrega** (puedes generar la tarjeta de texto y el SVG directamente desde el botón **Placa `@flydotio`** dentro de cualquier vitrina del museo).

## Premios cubiertos por el diseño

- **Grand Prize ($2.500) / Runner-up ($1.500)**: agente personal útil, memorable, seguro por diseño y divertido, que transforma vergüenza real de Git en remediación accionable.
- **Ugliest Sweater ($1.000)**: interruptor **«Modo Suéter Feo»** con gala navideña tejida a punto de cruz en CSS puro y copy festivo.
- **Deepgram**: síntesis de audioguías curatoriales de ~20 s vía conector Sprites 2 (`aura-2-celeste-es`) con fallback Web Speech API.
- **Pinecone**: indexación y búsqueda híbrida RRF de piezas sin exponer secretos.
- **Box**: archivo verificable (SHA-256) del dossier de cada Ronda Nocturna.

## Borrador de post para `@flydotio`

> Construí **El Museo de los Horrores** para #FlyHackmas: un agente curador que vive en un Fly.io Sprite, recorre mis repos públicos de GitHub por el gateway de Sprites (cero tokens en disco) y monta una galería web con mis peores commits — con evidencia real, audioguía de 20 s, búsqueda de piezas, censura automática de secretos, rondas nocturnas y **Modo Suéter Feo**.
>
> Código: `<URL-REPO>` · Demo: `<URL-DEMO>` · @flydotio
