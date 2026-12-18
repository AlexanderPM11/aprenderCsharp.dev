# Arquitectura de aprenderCsharp.dev

Este documento es la **fuente de verdad técnica** del repositorio. Si otro documento o comentario contradice lo escrito aquí, hay que corregir el otro documento. Las guías de `odd/` son documentos de trabajo o históricos y deben enlazar a esta referencia.

## 1. Resumen del producto

- **Sitio**: curso web en español **«Backend con C# y .NET, de cero a profesional»**.
- **Stack**: Astro 7 con adapter `@astrojs/node` (SSR), JavaScript/TypeScript en el cliente, `node:sqlite` (`DatabaseSync`) como base de datos, Node.js >= 22.23.4.
- **Dominio de producción**: `https://aprendecsharp.apolanco.com` (configurado en Dokploy y en `PUBLIC_URL`).
- **Contenido actual**: **8 fases, 47 lecciones**, 8 proyectos integradores de fase y 4 proyectos de portafolio adicionales.
- **Evaluaciones**: quiz por lección (5 de 6 preguntas al azar; aprueba 80%), examen de fase (10 preguntas al azar; aprueba 70%), ejercicio obligatorio por lección y **entrevistas técnicas complementarias con IA** al final de cada fase.
- **Experiencia de aprendizaje**: laboratorios guiados con pistas progresivas en cada lección, evaluaciones de recuperación (`/repaso`), retos de C# con pruebas ocultas (`/retos`) y mapa de competencias con recomendaciones personalizadas (`/competencias`). Todo es formativo y no altera el progreso, los exámenes ni el certificado.
- **Fechas y novedades**: cada lección muestra al final su fecha de creación y última actualización; `/novedades` publica el historial de versiones y cambios de contenido.
- **Certificado**: PDF verificable emitido al completar todas las lecciones publicadas y aprobar todos los exámenes de fase. La entrevista técnica es opcional y no afecta al certificado.
- **Panel**: administración completa en `/admin` (usuarios, contenido, certificados, copias, importación/exportación, auditoría y ajustes).

## 2. Mapa de carpetas

```
src/
  components/           componentes Astro (lecciones, sidebar, playground, entrevistas)
  layouts/              Base.astro (sitio), AdminLayout.astro (panel)
  lib/                  reglas y utilidades compartidas (progress.js, rules.js, icons.js)
  pages/                rutas SSR (público, cuenta, admin, API)
  scripts/              JavaScript de navegador (sesión, evaluaciones, playground, panel)
  server/
    app.js              composición de servicios y exportaciones para rutas
    db.js               apertura SQLite, transacciones y migraciones numeradas
    content.js          cursos/módulos/lecciones/preguntas, seed y migración de contenido
    service.js          cuentas, intentos, progreso, certificados y estadísticas
    interviews.js       entrevistas técnicas con IA: prompts, intentos, informes y notas
    learning.js         mapa de competencias, recomendaciones y laboratorios guiados
    challenges.js       catálogo de retos de C# y generador de arnés con pruebas ocultas
    changelog.js        historial público de versiones y cambios de contenido
    settings.js         ajustes tipados, tema, logo y marca del certificado
    certificates.js     listado/revocación/restauración de certificados emitidos
    certificate-pdf.js  generación del PDF del certificado
    backup.js           copias cifradas, restauración e importación
    backup-worker.js    empaquetado/desempaquetado en worker
    transfer.js         exportación/importación de datos (CSV/XLSX/JSON)
    users.js            gestión administrativa de usuarios
    audit.js            registro de auditoría encadenado
    jobs.js             trabajos en segundo plano y planificador
    http.js             envoltura de rutas API (sesión, permisos, CSRF, cuerpos)
    passwords.js        scrypt y verificación
    password-policy.js  política de contraseñas
    recovery.js         recuperación de contraseña por correo
    mailer.js           envío SMTP opcional
    seed/               contenido semilla versionado (fase-1.json … fase-8.json, course.json)
  styles/               CSS global y del panel
tests/                  pruebas node:test (unitarias, repositorio, API y web)
scripts/                arranque, creación de admin, build del playground, check-links
playground/             proyecto .NET que genera el compilador C# para el navegador
odd/                    notas históricas y guías de apoyo (ver docs/ARCHITECTURE.md)
```

## 3. Base de datos y migraciones

La base vive en `DATABASE_PATH` o `<DATA_DIR>/course.db` (por defecto `data/course.db`). Las migraciones están en `src/server/db.js`, numeradas y **no se editan una vez publicadas**; cualquier cambio de esquema se añade al final.

Versiones actuales (hasta `SCHEMA_VERSION = 9`):

1. Esquema original: `users`, `sessions`, `attempts`, `completions`, `certificates`.
2. Panel: roles/estados de usuario, `password_resets`, `courses`, `modules`, `lessons`, `questions`, `certificates` con curso congelado, `audit`, `settings`, `jobs`, `notifications`.
3. Certificados congelados, IDs de cuenta y claves de lección retiradas (`retired_lesson_keys`).
4. Copias de seguridad: `backups`, `restores`, `backup_state`.
5. Índices de cuentas (`sessions_by_user`, `password_resets_by_user`).
6. Niveles en lecciones (`lessons.level`), proyecto de fase (`modules.project`) y auditoría de migraciones de contenido (`content_migrations`).
7. Entrevistas técnicas (`interview_attempts`).
8. Integridad de entrevistas: estados `in_progress|completed|abandoned|expired`, `evaluation_source`, `verified`, `expires_at`, `abandoned_at`, `expired_at` y bloqueo de modificación de intentos cerrados.
9. Fecha de creación de lecciones (`lessons.created_at`) para mostrarla al final de cada lección junto con la última actualización.

Tablas relevantes:

- **Contenido**: `courses → modules → lessons → questions`. Las preguntas se guardan como JSON en `questions.data` con `scope` `quiz|exercise|exam`. `lessons.key` es estable (`fase-N/leccion-M`). `modules.project` guarda el proyecto integrador como JSON.
- **Aprendizaje**: `completions` (lección completada), `attempts` (intentos de quiz/exercise/exam y repaso `review`, con ítems y calificación), `certificates` (datos congelados del certificado: nombre, curso, lecciones, exámenes, revocación).
- **Entrevistas**: `interview_attempts` (ver sección 6).
- **Operación**: `settings` (JSON por clave), `audit` (encadenado por hash, con triggers que prohíben update/delete), `jobs`, `notifications`, `backups`, `restores`, `backup_state`.

## 4. Contenido y seed

- **Fuente en ejecución**: la base de datos. El panel (`/admin/cursos`) edita cursos, módulos, lecciones y preguntas.
- **Semilla**: `src/server/seed/fase-1.json` … `fase-8.json` y `course.json`. Solo se usa para llenar una base vacía una vez (`settings.content.seeded`).
- **Fases actuales**:
  1. Introducción a la programación y C# desde cero (`examKey: inicio`)
  2. Lógica y fundamentos de C# (`examKey: logica`)
  3. POO y fundamentos .NET (`examKey: poo`)
  4. C# moderno, estructuras de datos e ingeniería de software (`examKey: 1`)
  5. ASP.NET Core profesional (`examKey: 2`)
  6. Datos y persistencia (`examKey: 3`)
  7. Arquitectura y patrones (`examKey: 4`)
  8. Calidad, DevOps y nube (`examKey: 5`)
- Las fases 4–8 conservan los `examKey` antiguos (`1`–`5`) para no perder intentos ni certificados. La numeración visible y los slugs son `fase-1`…`fase-8`.
- **Migración de contenido v1→v2**: al arrancar, si `content.seeded` existe y `content.version` no es `2`, `content.js` renumera las 5 fases antiguas a 4–8 conservando IDs internos, progreso, intentos y certificados. Inserta las fases 1–3 y registra el mapeo en `content_migrations` (con triggers inmutables). `downgradeContent` revierte a v1 guardando el progreso de fases nuevas en la auditoría.
- **Parches de contenido**: las actualizaciones puntuales de lecciones ya publicadas viven en `CONTENT_PATCHES` (`content.js`). Se aplican una sola vez al arrancar, al migrar o al restaurar una copia, y su identificador queda en `settings['content.patches']` para no pisar ediciones posteriores del panel. Las bases nuevas ya reciben la semilla actualizada. Ejemplos: ampliación de tipos básicos en `fase-1/leccion-2`, de operadores/decisiones en `fase-1/leccion-3` y de métodos/parámetros en `fase-2/leccion-1`. Las lecciones restantes de las fases 1–3 (`fase-1/leccion-1` y `-4`, `fase-2/leccion-2` a `-4`, `fase-3/leccion-1` a `-4`) se profundizaron con un parche por lección (`…-profundidad`) que se aplica cuando la explicación guardada aún no contiene `<h3>Caso práctico`.
- **Niveles**: `basico`, `intermedio`, `avanzado`; visibles en el temario y la lección.
- **Proyectos**: cada fase tiene un proyecto integrador con `name`, `description`, `objective`, `functionalRequirements`, `technicalRequirements`, `knowledge`, `instructions`, `criteria`, `expectedResult`. Se muestran en `/proyectos`.
- **Lecciones**: campos `title`, `short`, `icon`, `level`, `objectives` (3), `explanation` (HTML saneado con al menos 2 diagramas), `analogy`, `definition`, `code`, `output`, `warning`, `diagram` (SVG/HTML saneado), `runnable`, `created_at`, `updated_at`, `quiz` y `exercise`. La fecha de creación y la última actualización se muestran al final de cada lección; el historial de versiones y cambios de contenido se mantiene en `src/server/changelog.js` y se publica en `/novedades`.

Guía de formato de banco: `odd/bank-guide.md`. Guía de contenido: `odd/content-guide.md`. Ambas actualizadas a la estructura actual.

## 5. Evaluaciones y certificados

- Todo el banco vive en la base de datos. **Las respuestas nunca se envían al navegador antes de aprobar**; `service.present()` elimina `answer`, `answers`, `reason`, `why`, `alternatives`, etc.
- Tipos soportados en `quiz`, `exam` y `exercise`: `choice`, `case`, `multi`, `truefalse` (con justificación), `bug`, `analysis`, `output`, `order`, `problem` y `code`. `code` admite `alternatives`.
- Reglas (`src/lib/rules.js`): `quizSize=5`, `quizScore=80`, `examSize=10`, `examScore=70`, `exerciseScore=100`.
- **Mejor nota**: repetir una evaluación conserva todos los intentos en el historial, pero el progreso, el estado del examen, las competencias, la ficha del alumno y las notas medias de estadísticas/exportación usan siempre la calificación máxima por persona y evaluación.
- Validación en `content.validateQuestion()`; calificación en `service.startAttempt()/submit()`; UI en `src/scripts/assessment.js`.
- Una lección se completa (`completeLesson`) solo tras aprobar su quiz y su ejercicio. El examen se desbloquea al completar todas las lecciones de la fase.
- Certificado: se emite al cumplir todas las lecciones publicadas y exámenes de fase; datos congelados para que cambios posteriores del curso no alteren certificados emitidos. PDF en `certificate-pdf.js` con textos, firma, logo, color y crédito de desarrollo configurables. Verificación pública en `/verificar/[code]`.
- El panel puede revocar/restaurar certificados y emitir certificados faltantes.

### Experiencia de aprendizaje

- **Laboratorios guiados** (`src/server/learning.js` → `LessonLab.astro`): cada lección muestra pasos, pistas progresivas que no revelan la respuesta y enlace al ejercicio. Los retos relacionados aparecen cuando la lección tiene uno.
- **Recuperación** (`/repaso`): usa el mismo flujo de intentos con `kind='review'` y destino `general` o el slug de una fase anterior; mezcla 5 preguntas de quiz de fases previas, no aplica espera, explica cada respuesta al corregir y no cuenta para progreso ni certificados.
- **Mapa de competencias** (`/competencias`): calcula dominio 0–100% por competencia (fundamentos, POO, C# moderno, colecciones/LINQ, algoritmos, ASP.NET Core, datos, arquitectura y calidad/DevOps) con pesos de quiz (2), ejercicio (1), lección completada (1) y examen (4), usando el mejor intento por evaluación. Estados: dominado ≥80%, en desarrollo ≥50%, necesita reforzar y sin actividad. También sugiere próximos pasos, lecciones a reforzar, retos y errores frecuentes; las entrevistas externas aparecen como orientación autodeclarada.
- **Retos de C#** (`/retos`, `/retos/:id`, `src/pages/api/challenges/:id/check.js`): catálogo en `src/server/challenges.js` con enunciado, pasos, pistas, explicación y pruebas ocultas. Las pruebas no salen en el HTML; al pulsar «Comprobar» un usuario autenticado recibe el arnés de pruebas y el navegador compila y ejecuta el C# con el worker WASM del playground. No requieren .NET en el servidor y no guardan intentos ni alteran el progreso.
- **Entrada de consola en el playground**: el panel TERMINAL incluye `data-run-input` (una línea por cada `Console.ReadLine`). El cliente envía `{ code, input }` al worker, que llama a `Runner.Run(code, input)`; el runner instala un `StringReader` antes de ejecutar para que `Console.ReadLine` funcione en WebAssembly. El worker y `_framework/dotnet.js` se solicitan con `?v=<última versión del changelog>` para invalidar la caché del navegador/CDN tras cada despliegue.

## 6. Entrevistas técnicas con IA

Implementación en `src/server/interviews.js`, UI en `InterviewSection.astro` / `InterviewReport.astro`, rutas `src/pages/[fase]/entrevista*` y API en `src/pages/api/interviews/`.

- **Ubicación**: sección «Entrevista técnica con IA» al final del examen de cada fase (`/fase-N/examen`), página propia `/fase-N/entrevista`, enlaces en índice, menú y columna de `/progreso`.
- **Prompt**: se genera dinámicamente desde el contenido real de la fase (título, descripción, lecciones, objetivos, definiciones, errores comunes, código, ejercicios sin respuestas, proyecto, competencias, tecnologías y nivel). Incluye reglas de entrevistador, tipos de pregunta, plan de 8–12 preguntas principales + 2–4 profundizaciones, 8–12 ejercicios de examen, rúbrica 60/40, informe y esquema JSON. No incluye preguntas ni explicaciones de respuestas del banco. Se guarda `prompt`, `prompt_hash` y `prompt_version`.
- **Flujo**: el estudiante inicia un intento (se guarda fecha, vencimiento a 24 h y prompt), copia el prompt para un agente externo por voz y pega el JSON final del agente.
- **Estados**: `in_progress`, `completed`, `abandoned`, `expired`. Los intentos abiertos pueden abandonarse; los vencidos se marcan automáticamente al consultar/operar. Un intento cerrado no se puede modificar (trigger SQLite). Se permite repetir y se conserva todo el historial.
- **Integridad y verificación**:
  - `evaluation_source`: `external_agent` (autodeclarado), `backend_ai` o `manual_review`.
  - `verified` (0/1): por defecto `0`. **Todo informe pegado por el estudiante se guarda como `external_agent` y `verified=0`.**
  - La rúbrica se valida y recalcula en el servidor (60 puntos: 15/15/15/10/5) y el examen debe sumar 40 puntos máximos entre 8–12 ejercicios. El total es 0–100 y el nivel se calcula con la escala oficial.
  - Se almacenan respuestas (`studentAnswer`), resumen (`answerSummary`), evidencias (`evidence`), evaluación y mejora por pregunta/ejercicio, además de fortalezas, debilidades, errores, recomendaciones, temas a repasar y respuestas mejoradas.
  - La UI etiqueta los resultados externos como **autodeclarados (no verificados)** y aclara que son orientativos y no certifican dominio oficial.
  - `createInterviews().submitVerifiedEvaluation(...)` está reservado para un evaluador de IA del backend o revisión manual futuro; no está expuesto como endpoint al estudiante.
- **Relación con progreso/certificado**: complementaria y opcional. `service.js` no la usa para completar lecciones, aprobar exámenes ni emitir certificados. El ajuste `interviews.required` existe con valor `false` para políticas futuras.
- **API**: `GET /api/interviews?phase=`, `POST /api/interviews/start`, `GET /api/interviews/:id`, `POST /api/interviews/:id/report`, `POST /api/interviews/:id/abandon`. Todas requieren sesión y validan propiedad del intento.

## 7. Autenticación, sesiones y seguridad

- Contraseñas con scrypt versionado (`passwords.js`) y política en `password-policy.js`; nunca se guardan en claro. Recuperación por enlace de un solo uso (1 hora) si SMTP está configurado.
- Sesiones con token aleatorio; en BD solo hash SHA-256; máximo 10 sesiones activas por cuenta; cookie `HttpOnly`, `SameSite=Lax`, `Secure` salvo `PUBLIC_URL` http.
- Roles: `student`, `admin`, `superadmin`; permisos fijos en `permissions.js`. Solo superadmin gestiona roles, borrado de usuarios, descarga/importación/restauración de copias, importación de datos y ajustes de seguridad.
- API bajo `route()` (`http.js`): sesión, permisos (404/403), CSRF (`Sec-Fetch-Site`/`Origin`/`Referer`), JSON obligatorio y límites de tamaño, confirmación reforzada `{ confirm, password }` para operaciones destructivas y auditoría.
- Límite de intentos de acceso/registro y recuperación; IP real con `TRUST_PROXY`.
- Secretos solo por variables de entorno (`.env` local ignorado por git): SMTP, `BACKUP_KEY`, `ADMIN_BOOTSTRAP_*`, etc.

## 8. Copias de seguridad y transferencia de datos

- **Copias (`backup.js` + `backup-worker.js`)**: archivo cifrado AES-256-GCM con manifiesto, hash SHA-256 por entrada, snapshot SQLite (`VACUUM INTO`) y carpeta `files`. Clave en `BACKUP_KEY` o `DATA_DIR/backup.key`. Restauración valida integridad/compatibilidad, crea copia de seguridad previa, sustituye atómicamente y mantiene la auditoría; si falla, rollback. Los respaldos se guardan por defecto en `DATA_DIR` o en directorio configurado. Copias de esquemas antiguos se migran al restaurar; contenido v1 se actualiza.
- **Datos (`transfer.js`)**: exportación/importación CSV/XLSX/JSON de usuarios, cursos, inscripciones, avance, resultados, certificados y estadísticas. No es un respaldo completo y no incluye contraseñas, contenido ni archivos.
- Las pruebas nunca usan `data/` ni el puerto 4400.

## 9. Configuración y despliegue

Dockerfile multi-etapa:
1. `playground`: compila el compilador C# WebAssembly con `mcr.microsoft.com/dotnet/sdk:10.0`.
2. `build`: `npm ci`, build Astro y `npm prune --omit=dev`.
3. `runtime`: Node slim, usuario `node`, `DATA_DIR=/data`, puerto 4400, healthcheck `/api/me`.

Variables principales: `DATA_DIR`, `DATABASE_PATH`, `QUIZ_COOLDOWN_SECONDS`, `PUBLIC_URL`, `BACKUP_KEY`, `NOTIFY_WEBHOOK_URL`, `TRUST_PROXY`, `SMTP_*`, `CONTACT_RECIPIENT_EMAIL`, `PORT`, `HOST`, `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_PASSWORD`.

- **Dokploy**: aplicación `aprendecsharp.apolanco.com` (dominio `https://aprendecsharp.apolanco.com`), buildType `dockerfile`, rama `main`, `PUBLIC_URL=https://aprendecsharp.apolanco.com`, `TRUST_PROXY=1`, volumen persistente `course-data` en `/data`.
- **Local**:
  - `npm install`
  - `npm run build:playground` (una vez; genera `public/playground/_framework`)
  - `npm run build`
  - `npm run dev` (puerto 4400) o `node --env-file=.env scripts/start.js`
  - `npm test` (requiere build previo), `npm run check:links` (requiere build previo)
- El primer superadmin local se crea con `ADMIN_BOOTSTRAP_EMAIL/PASSWORD` al usar `scripts/start.js`, o promoviendo una cuenta existente con `npm run admin:create -- correo`.

## 10. Pruebas y calidad

- `tests/*.test.js` con `node:test` y `--test-concurrency=1`.
- Cobertura: banco/contenido, evaluaciones, cuentas y sesiones, permisos, auditoría, copias/restauración, datos, certificados, playground, retención/migraciones, entrevistas, experiencia de aprendizaje (competencias, repaso, laboratorios y retos) y web end-to-end.
- `tests/helpers/server.js` arranca el servidor compilado en carpetas temporales; `tests/helpers/seed.js` lee la semilla real.
- `npm run check:links` verifica enlaces internos, títulos, orden del índice y páginas del curso.

## 11. Mapa documental

| Documento | Uso |
|---|---|
| `docs/ARCHITECTURE.md` | Fuente de verdad técnica (este archivo) |
| `AGENTS.md` | Guía rápida obligatoria para agentes/desarrolladores |
| `README.md` | Puesta en marcha, variables, panel y despliegue |
| `odd/bank-guide.md` | Formato actual del banco en `src/server/seed/fase-N.json` |
| `odd/content-guide.md` | Guía actual para crear/editar contenido |
| `odd/admin-design.md` | Diseño histórico del panel (contexto) |
| `odd/tasks/*.md` | Registros históricos de tareas |
