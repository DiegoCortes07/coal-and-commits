# Curaduría, Detectores Forenses y Censura de la Bóveda

Este documento detalla cómo `lib/detectors.mjs`, `lib/redact.mjs`, `lib/audioguide.mjs` y `lib/lessons.mjs` convierten el historial real de Git en piezas exhibibles y accionables.

---

## Criterios de las 6 Vitrinas

### Vitrina I · El Gran Commit Único (`gran-commit-unico`)
- **Señales**: commit no-merge con alto radio de impacto (`>= 8` archivos o `>= 350` líneas modificadas, o `>= 5` archivos y `>= 150` líneas con mensaje pobre) acompañado de un asunto vago (`update`, `wip`, `changes`, `final`, `stuff`, `cosas`, `cambios`, `.`, o `<= 12` caracteres sin estructura Conventional Commit).
- **Evidencia**: SHA completo, conteo de archivos, `+líneas / -líneas`, archivos principales y asunto original redactado.
- **Lección**: commits atómicos, `git add -p`, división por áreas/directorios detectados y Conventional Commits.

### Vitrina II · El Fix Eterno (`fix-eterno`)
- **Señales**: racha de `>= 3` commits consecutivos (con separación menor a 30 días entre commits de la racha) con mensajes de reintento (`fix`, `fix2`, `otra vez`, `ahora sí`, `typo`, `pls`, `prueba`, `oops`, `hotfix`, `debug`).
- **Evidencia**: cadena completa de SHAs en `relatedCommits`, minutos transcurridos entre intentos y archivos repetidamente golpeados.
- **Lección**: reproducción local, ciclo RED→GREEN con test de regresión y hooks `pre-push`.

### Vitrina III · El Archivo que Nunca Duerme (`archivo-inmortal`)
- **Señales**: rutas commiteadas con sufijos de respaldo o versionado manual (`final_final`, `_v2`, `_v3`, `_old`, `_bak`, `_backup`, `_copia`, `_copy`, `_nuevo`, `_definitivo`, `_respaldo`, `_temp`, `_tmp`, `.orig`) y grupos de archivos hermanos en el mismo directorio.
- **Evidencia**: lista exacta de rutas fantasma, commit introductor y hermanos detectados.
- **Lección**: usar ramas y etiquetas Git en lugar de copias; comandos `git rm` exactos y patrones `.gitignore`.

### Vitrina IV · Madrugada de Pánico (`madrugada-panico`)
- **Señales**: commits cuyo reloj local del autor (`parseLocalClock` preservando el offset ISO-8601 original, por ejemplo `-03:00`) cae entre `01:00` y `05:30` inclusive. Aumenta la severidad entre `02:30` y `04:45` o ante palabras de pánico (`urgente`, `prod`, `crash`, `ayuda`, `hotfix`, `deploy`, `no funciona`).
- **Evidencia**: reloj local exacto con offset, archivos modificados y asunto.
- **Lección**: fatiga cognitiva, feature flags, staging gates, ventanas de despliegue y runbook de rollback.

### Vitrina V · El Día que Borraste y Volviste a Pegar (`borrar-y-pegar`)
- **Señales**:
  - **Patrón A**: `Revert "..."` seguido de `Revert "Revert ..."` o reaplicación del mismo asunto.
  - **Patrón B**: archivo con estado `removed` en un commit y `added` en un commit posterior.
  - **Patrón C**: borrado masivo (`>= 120` líneas) seguido en los siguientes commits por reinserción masiva en archivos coincidentes.
- **Evidencia**: par de commits en `relatedCommits`, tiempo entre el pánico y la resurrección, y archivos involucrados.
- **Lección**: `git bisect`, feature flags y despliegues canario en vez de péndulos sobre `main`.

### Vitrina VI · La Bóveda Censurada (`boveda-censurada`)
- **Señales**:
  - Patrones de alta confianza en líneas añadidas (`+`) o mensajes: AWS (`AKIA...`), GitHub (`ghp_`, `github_pat_`, `gho_`), Stripe (`sk_live_`, `sk_test_`), OpenAI/Anthropic (`sk-...`), Slack (`xox[baprs]-...`), bloques `-----BEGIN ... PRIVATE KEY-----`, URLs de base de datos con contraseña y asignaciones hardcoded (`password=`, `api_key=`, `secret=`, excluyendo placeholders como `changeme` o `example`).
  - Nombres de archivo sensibles commiteados: `.env`, `.env.production`, `.env.local`, `id_rsa`, `id_ed25519`, `*.pem`, `*.key`, `credentials.json`, `service-account*.json`, `.npmrc`, `secrets.yml/json` (excluyendo `.env.example`, `.sample`, `.template` y `*.pub`).
- **Invariante de seguridad**:
  - Severidad siempre `critica`.
  - **Ningún valor secreto crudo entra al JSON del museo, al guion de audioguía, al índice de búsqueda ni al archivo Box.** Todo se sustituye en origen por `[CENSURADO · <tipo> · <n> caracteres]`.
  - Se excluyen las líneas de eliminación (`-`) de los diffs para no culpar a commits que justamente limpiaron un secreto, aunque `redactText` sigue limpiando todo texto de salida.
- **Lección**: rotación inmediata (asumir compromiso permanente una vez hecho `git push`), purga de historial con `git filter-repo`, `.gitignore`, GitHub Push Protection y mover las integraciones al gateway de **Fly.io Sprites Connectors**.

---

## Audioguías (~20 segundos)

`lib/audioguide.mjs` compone un guion curatorial en español de 45 a 68 palabras (~17–24 s a ~2.7 palabras/segundo), usando siempre la evidencia real de cada pieza (repositorio, hora/fecha, métrica y lección final) y pasando el resultado por `redactText`.
