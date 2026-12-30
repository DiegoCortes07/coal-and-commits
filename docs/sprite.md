# Ejecutar «El Museo de los Horrores» en un Fly.io Sprite

**Guía operativa para el dueño del Sprite.** Las pruebas automatizadas (`node --test`) y el modo `demo` corren 100% offline y no prueban una conexión viva con Fly.io. Para activar el curador real sobre tus repositorios públicos de GitHub y verificar los conectores opcionales (Deepgram, Pinecone, Box), ejecuta estos pasos dentro de un **Sprites 2** Sprite bajo tu control.

---

## 1. Crear o elegir el Sprite

Usa tu cuenta de Fly.io y la organización donde viven tus conectores de Sprites 2. Reemplaza `TU-ORG` por tu organización y elige el nombre del Sprite (ejemplo: `museo-horrores`):

```sh
fly sprites create -o TU-ORG museo-horrores --skip-console
ssh museo-horrores--default--TU-ORG@sprites.dev
```

Dentro del Sprite, comprueba las herramientas base (Node.js 22+, Git y tar):

```sh
node --version
git --version
tar --version
```

---

## 2. Comprobar el catálogo real de conectores en el Sprite

Primero verifica qué conectores están disponibles o conectados en tu organización:

```sh
sprite-env connectors find github
sprite-env connectors find deepgram
sprite-env connectors find pinecone
sprite-env connectors find box
```

- **GitHub (obligatorio para `scan`)**: autentica tu cuenta personal de GitHub en el panel de Fly.io y limita el acceso a este Sprite con rutas **GET** de solo lectura:
  - `/user`
  - `/user/repos`
  - `/repos/{owner}/{repo}`
  - `/repos/{owner}/{repo}/commits`
  - `/repos/{owner}/{repo}/commits/{sha}`
- **Deepgram, Pinecone y Box (opcionales — premios de partners)**: si tu organización ya los expone como conectores Sprites 2 (`match: "connected"`), el curador los detectará y activará automáticamente sin tocar credenciales en disco. Si alguno no está disponible en tu catálogo o figura como `available`/`restricted`, el museo sigue funcionando al 100% con degradación limpia (Web Speech API, búsqueda híbrida local BM25 y rastro local `archive/trail.json`).

Sal del shell remoto (`exit`) antes de transferir el código.

---

## 3. Enviar solo el código de la aplicación (sin `.git` ni secretos)

Desde tu copia local (con los cambios commiteados), empaqueta únicamente los archivos necesarios:

```sh
git archive --format=tar --prefix=museo-de-los-horrores/ -o ../museo-source.tar HEAD -- curator.mjs package.json index.html lib web docs README.md
tar -tf ../museo-source.tar
scp ../museo-source.tar museo-horrores--default--TU-ORG@sprites.dev:/home/sprite/museo-source.tar
ssh museo-horrores--default--TU-ORG@sprites.dev
```

Dentro del Sprite, extrae y ejecuta el diagnóstico de conectores:

```sh
cd /home/sprite
test ! -e museo-de-los-horrores && tar -xf museo-source.tar
cd museo-de-los-horrores
node curator.mjs probe
```

Comprueba que `github` aparezca como `connected` con `http://sprite.internal/v1/gateway/github...`. **Nunca pegues salidas crudas de descubrimiento ni payloads de red en issues o grabaciones.**

---

## 4. Ejecutar tu primer escaneo y validar evidencia

Prueba primero con un repositorio público propio pequeño y luego con el escaneo general:

```sh
node curator.mjs scan --repo TU-USUARIO/TU-REPO --out .museo/prueba-uno
node curator.mjs scan --max-repos 8 --max-commits 40 --out .museo/galeria-github
```

Revisa `.museo/galeria-github/receipt.json`:
- Verifica `source: "github"`, `provenance.zeroTokensOnDisk: true`, y compara uno de los SHAs exhibidos con el commit real en GitHub.
- Si aparece alguna pieza en **La Bóveda Censurada**, confirma que el secreto está reemplazado por `[CENSURADO · ...]` y rota esa credencial cuanto antes.

---

## 5. Rondas Nocturnas (crecimiento automático del museo)

El comando `round` acumula piezas nuevas sin duplicar las ya catalogadas, preserva audios de Deepgram ya sintetizados, actualiza `state/rounds.jsonl` y genera el dossier de archivo (Box o `archive/trail.json`):

```sh
node curator.mjs round --mode scan --state /home/sprite/museo-state --out /home/sprite/museo-live
```

Ejemplo de entrada `crontab -e` dentro del Sprite para patrullar todas las madrugadas a las 03:33:

```cron
33 3 * * * cd /home/sprite/museo-de-los-horrores && node curator.mjs round --mode scan --state /home/sprite/museo-state --out /home/sprite/museo-live >> /home/sprite/museo-rounds.log 2>&1
```

---

## 6. Servir el museo en vivo (o exportar copia estática)

Para levantar el museo con servidor web y API de búsqueda en vivo (`/api/museum`, `/api/search`, `/api/rounds`, `/api/health`):

```sh
node curator.mjs serve --dir /home/sprite/museo-live --host 0.0.0.0 --port 8080
```

Para inspeccionar una exhibición en privado en tu máquina local:

```sh
scp -r museo-horrores--default--TU-ORG@sprites.dev:/home/sprite/museo-live ./.museo/descarga-sprite
```

Luego abre `.museo/descarga-sprite/index.html` en tu navegador (funciona offline sin servidor).

---

## Diagnóstico rápido

| Síntoma | Qué revisar |
| --- | --- |
| `github` figura `offline` | Estás ejecutando `probe`/`scan` fuera de un Fly.io Sprite (donde no existe `sprite-env`). Usa `demo` o `local` en tu PC. |
| `github` figura `available` o `restricted` | Completa OAuth en el dashboard de Fly.io y revisa la política de acceso del Sprite. Nunca pongas un PAT en disco. |
| `deepgram` / `pinecone` / `box` no conectados | El museo funciona completo con Web Speech API, búsqueda híbrida local y rastro en `archive/trail.json`. Revisa en el Sprite si esos conectores están habilitados en tu organización. |
| Un repo público no aparece en `scan` | Se excluyen automáticamente forks, repositorios archivados, repositorios privados y repositorios de organizaciones externas a tu login personal. |
