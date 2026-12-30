/**
 * Actionable engineering lessons engine for «El Museo de los Horrores».
 * Pairs curatorial humor with concrete remediation targets, copyable commands,
 * verification checklists, and preventive guardrails.
 */

import { redactText } from './redact.mjs';

function safeShellArg(value) {
  const clean = redactText(String(value || '')).replace(/[\r\n\0]/g, '').trim();
  if (!clean) return "''";
  if (/^[A-Za-z0-9._/@:-]+$/.test(clean)) return clean;
  return `'${clean.replace(/'/g, "'\\''")}'`;
}

function pickTargets(evidence, fallback) {
  const files = Array.isArray(evidence?.files)
    ? evidence.files
        .map((f) => redactText(String(f || '').trim()))
        .filter(Boolean)
        .slice(0, 6)
    : [];
  return files.length > 0 ? files : fallback;
}

function shortShaOf(evidence) {
  const raw = String(evidence?.shortSha || evidence?.sha || 'HEAD').slice(0, 7);
  return /^[a-f0-9]{4,40}$/i.test(raw) ? raw : 'HEAD';
}

function buildChecklist(prefix, items) {
  return items.map((text, idx) => ({
    id: `${prefix}-${idx + 1}`,
    text: redactText(text),
  }));
}

/**
 * Build a concrete, wing-specific engineering lesson grounded in real commit evidence.
 * @param {string} wingId
 * @param {object} evidence
 * @param {object} [metrics]
 */
export function buildLesson(wingId, evidence = {}, metrics = {}) {
  const sha = shortShaOf(evidence);
  const repo = redactText(String(evidence?.repo || 'el repositorio'));
  const targets = pickTargets(evidence, [`commit ${sha} en ${repo}`]);
  const primaryFile = targets[0];

  switch (wingId) {
    case 'gran-commit-unico': {
      const filesCount = Number(metrics?.filesChanged) || targets.length;
      const totalLines = Number(metrics?.totalLines) || 0;
      return {
        title: 'Commits atómicos y mensajes con intención (Conventional Commits)',
        summary: redactText(
          `El commit ${sha} concentró ${filesCount} archivo(s) y ${totalLines} líneas bajo un mensaje críptico. Divide cambios independientes con staging interactivo y documenta el porqué antes de empujar.`,
        ),
        whyItMatters:
          'Los commits monolíticos sin contexto rompen git bisect, bloquean revisiones de código efectivas y convierten un revert sencillo en una cirugía de alto riesgo.',
        targets,
        commands: [
          `git show --stat ${sha}`,
          'git add -p',
          `git log -n 5 --oneline -- ${safeShellArg(primaryFile)}`,
        ],
        checklist: buildChecklist('gcu', [
          `Auditar el alcance de ${sha} y separar refactors, estilos y lógica de negocio en futuros PRs.`,
          'Usar `git add -p` para confirmar solo hunks relacionados con una única intención.',
          'Adoptar el formato `tipo(alcance): resumen imperativo` con contexto del porqué en el cuerpo.',
          'Definir un límite orientativo de tamaño de PR (~300–400 líneas) con alertas automáticas en CI.',
        ]),
        guardrail:
          'Activar un hook `commit-msg` (o check en CI) que rechace mensajes genéricos (`wip`, `update`, `changes`, `fix`) y avise cuando un PR supere 400 líneas modificadas.',
      };
    }

    case 'fix-eterno': {
      const streak = Number(metrics?.streakLength) || Math.max(3, evidence?.relatedCommits?.length || 3);
      const elapsed = Number(metrics?.elapsedMinutes) || 0;
      return {
        title: 'Prueba localmente y compacta tus intentos antes de publicar',
        summary: redactText(
          `En ${repo} se encadenaron ${streak} commits consecutivos de corrección${elapsed > 0 ? ` en ${elapsed} minutos` : ''}. Valida el cambio en local con tests rápidos y usa autosquash antes de compartir la rama.`,
        ),
        whyItMatters:
          'Usar el repositorio remoto o CI como compilador contamina el historial, multiplica ejecuciones de pipelines y oculta la causa raíz real del fallo.',
        targets,
        commands: [
          `git log -n ${streak} --oneline ${sha}`,
          `git rebase -i --autosquash ${sha}~${streak}`,
          `git commit --fixup=${sha}`,
        ],
        checklist: buildChecklist('fix', [
          'Reproducir el error en local y añadir un test de regresión antes de editar la solución.',
          'Ejecutar el linter y los tests focalizados localmente antes de cada `git push`.',
          'Compactar commits de prueba (`fix2`, `typo`, `ahora sí`) con `git rebase -i` o Squash Merge en el PR.',
          `Revisar la estabilidad de ${primaryFile} para eliminar parches acumulados y código muerto.`,
        ]),
        guardrail:
          'Configurar un hook `pre-push` que corra los tests focalizados y habilitar Squash & Merge en pull requests para mantener la rama principal limpia.',
      };
    }

    case 'archivo-inmortal': {
      const clusterSize = Number(metrics?.siblingClusterSize) || targets.length;
      const rmTargets = targets.slice(0, 3).map(safeShellArg).join(' ');
      return {
        title: 'Confía en el historial de Git y elimina las copias fantasma',
        summary: redactText(
          `Se detectaron ${clusterSize} variantes o copias con sufijos fantasma (${targets.slice(0, 2).join(', ')}). Consolida una única fuente de verdad y deja que Git guarde las versiones anteriores.`,
        ),
        whyItMatters:
          'Mantener copias `_old`, `_backup` o `_final_final_v2` provoca ediciones en el archivo equivocado, bugs fantasma en producción y deuda cognitiva para todo el equipo.',
        targets,
        commands: [
          `git log --stat -- ${safeShellArg(primaryFile)}`,
          `git rm ${rmTargets}`,
          'git tag archive/respaldo-antes-limpieza && git status',
        ],
        checklist: buildChecklist('arc', [
          `Comparar con \`git diff --no-index\` la versión activa frente a ${primaryFile} para confirmar que no hay lógica perdida.`,
          'Crear un tag o rama de respaldo temporal solo si se requiere referencia rápida, en lugar de duplicar archivos.',
          'Eliminar con `git rm` todas las copias `_final`, `_old`, `_bak`, `_copia` y `_v2` obsoletas.',
          'Actualizar `.gitignore` para impedir que archivos `.bak`, `.orig` y `.tmp` entren al índice.',
        ]),
        guardrail:
          'Agregar una regla en CI y `.gitignore` que bloquee archivos nuevos con patrones `*final_final*`, `*_old*`, `*_backup*`, `*_copia*`, `*.bak` y `*.orig`.',
      };
    }

    case 'madrugada-panico': {
      const localTime = redactText(String(evidence?.localTime || metrics?.localTime || 'la madrugada'));
      return {
        title: 'Congela cambios de madrugada: runbooks, feature flags y revisión diurna',
        summary: redactText(
          `El commit ${sha} nació a las ${localTime} hora local en ${repo}. Cuando surja un incidente nocturno, prioriza mitigación reversible (rollback o feature flag) y deja los refactors para la luz del día.`,
        ),
        whyItMatters:
          'La fatiga entre la 01:00 y las 05:30 multiplica los errores de omisión, los despliegues sin tests y las regresiones secundarias que empeoran un incidente activo.',
        targets,
        commands: [
          `git show ${sha}`,
          `git revert --no-edit ${sha}`,
          `git log --since="1 day ago" --stat -- ${safeShellArg(primaryFile)}`,
        ],
        checklist: buildChecklist('mad', [
          `Realizar una revisión fresca con luz del día sobre el diff completo de ${sha}.`,
          'Añadir un test automatizado que cubra el escenario exacto que disparó el cambio nocturno.',
          'Documentar el incidente y su procedimiento de rollback en un runbook reproducible.',
          'Proteger cambios arriesgados detrás de feature flags o despliegues canary reversibles en segundos.',
        ]),
        guardrail:
          'Exigir revisión de pares y checks de CI obligatorios en la rama principal, junto con despliegues con rollback en un clic para evitar cirugía directa de madrugada.',
      };
    }

    case 'borrar-y-pegar': {
      const pattern = String(metrics?.pattern || 'péndulo de historial');
      return {
        title: 'Usa ramas efímeras, feature flags y pruebas de humo antes de revertir en cadena',
        summary: redactText(
          `Se detectó un ciclo de «${pattern}» alrededor de ${sha} en ${repo}. Aísla experimentos grandes en ramas cortas y valida con pruebas de integración antes de borrar o restaurar bloques completos.`,
        ),
        whyItMatters:
          'Los reverts de reverts y archivos resucitados rompen la trazabilidad de git blame, reintroducen bugs ya resueltos y generan conflictos dolorosos en ramas paralelas.',
        targets,
        commands: [
          `git log --oneline --graph -n 10 -- ${safeShellArg(primaryFile)}`,
          `git diff ${sha}~1 ${sha} --stat`,
          'git switch -c feat/experimento-aislado',
        ],
        checklist: buildChecklist('byp', [
          `Inspeccionar el historial de ${primaryFile} para confirmar que ningún parche intermedio se perdió en el vaivén.`,
          'Añadir un test de humo o contrato que valide la funcionalidad antes de fusionar eliminaciones grandes.',
          'Usar feature flags o ramas de preview en lugar de revertir y volver a aplicar commits en `main`.',
          'Documentar en el mensaje de revert qué fallo concreto motivó la marcha atrás y qué condición exige reintroducirlo.',
        ]),
        guardrail:
          'Habilitar entornos de preview y tests de integración automáticos en cada PR para detectar roturas antes de llegar a la rama principal.',
      };
    }

    case 'boveda-censurada': {
      const count = Number(metrics?.secretFindingsCount) || 1;
      const sensitiveList = targets.slice(0, 3);
      const filterArgs = sensitiveList.map((f) => `--path ${safeShellArg(f)}`).join(' ');
      return {
        title: 'Rotación inmediata, purga del historial y escaneo preventivo de secretos',
        summary: redactText(
          `La Bóveda detectó ${count} indicio(s) de credenciales o archivos sensibles en ${sha} (censurados en origen). Un secreto que tocó Git debe considerarse comprometido aunque se borre en un commit posterior.`,
        ),
        whyItMatters:
          'Bots automatizados escanean repositorios públicos en segundos tras un push; dejar credenciales o archivos `.env` en el historial expone cuentas cloud, bases de datos y facturación.',
        targets,
        commands: [
          'gitleaks detect --source . --redact',
          `git filter-repo --invert-paths ${filterArgs || '--path .env'}`,
          'git check-ignore -v .env .env.local',
        ],
        checklist: buildChecklist('bov', [
          'ROTACIÓN PRIMERO: revocar y regenerar inmediatamente todas las claves, tokens o contraseñas comprometidas en su proveedor.',
          `Purgar los archivos sensibles (${sensitiveList.join(', ')}) del historial completo con \`git filter-repo\` o BFG Repo-Cleaner.`,
          'Mover las variables a un gestor de secretos (Sprites connectors, Fly Secrets, Vault) y dejar solo `.env.example` con placeholders.',
          'Añadir `.env*` (salvo `.env.example`), `*.pem`, `*.key` y `credentials.json` a `.gitignore`.',
          'Revisar logs de auditoría del proveedor en busca de accesos no autorizados desde la fecha del commit.',
        ]),
        guardrail:
          'Instalar `gitleaks` en pre-commit y activar GitHub Secret Scanning con Push Protection para bloquear cualquier credencial antes de salir de tu máquina.',
      };
    }

    default:
      return {
        title: 'Higiene continua del historial de Git',
        summary: redactText(
          `Revisa el commit ${sha} en ${repo} y aplica prácticas de commits atómicos, validación local y protección automatizada.`,
        ),
        whyItMatters:
          'Un historial de Git limpio es la mejor documentación viva durante incidentes, auditorías y onboarding de nuevos integrantes.',
        targets,
        commands: [`git show --stat ${sha}`, 'git log -n 5 --oneline'],
        checklist: buildChecklist('gen', [
          `Auditar los archivos tocados en ${sha}.`,
          'Añadir pruebas automatizadas para evitar regresiones.',
          'Configurar hooks de validación antes de hacer push.',
        ]),
        guardrail: 'Mantener checks automáticos en CI y revisión de código en cada cambio.',
      };
  }
}
