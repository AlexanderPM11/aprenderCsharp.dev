# Admin panel: specs and design (branch feat/admin-panel)

UI text in Spanish (neutral, "tú"); code comments in Spanish like the rest of the repo. Astro 7 + node adapter + node:sqlite. No new dependency unless clearly needed (say why). No decorative or simulated actions: every button works end to end. Keep every existing feature, URL and design language (src/styles/global.css tokens, src/components/Icon.astro).

## Specs (from the user's request)
- S1 Dashboard: total/active/inactive/new users, total/published/unpublished courses, lessons and evaluations, completed courses, certificates, recent activity, last backups status, growth and usage charts (inline SVG).
- S2 Users: list, search and filter by name, email, status, registration date; profile; courses; progress, grades, attempts; certificates; activate, deactivate, suspend, restore; edit; secure password reset; delete with confirmation; roles and permissions; per-user activity history.
- S3 Backups (most important): manual full backup of everything needed to rebuild the platform (database, users, roles, courses, modules, lessons, content, exercises, answers, grades, progress, certificates, settings, uploaded files/images/documents); history with date, size, type, status, duration; download; delete with confirmation; flag incomplete/failed; show result. Import a previously exported backup; validate integrity and compatibility before restore; show a summary; warn about overwriting; full restore; never leave a partial or corrupt system; record who restored and when. Database and files.
- S4 Data export/import, clearly distinct from backup: export users, courses, enrollments, academic progress, evaluation results, certificates, general statistics as CSV, Excel, JSON as fits; imports validate, detect duplicates and show errors before confirming.
- S5 Courses: list; create, edit, publish, unpublish, archive; manage modules and lessons; view exercises and evaluations; review grades; completion statistics; manage issued certificates; detect inconsistencies in content or progress.
- S6 Audit: central log of admin login/logout, user create/edit/delete, role/permission changes, content changes, backup generate/download/import, restores, exports, settings changes; each with date, actor, action, result, IP; protected against modification or deletion.
- S7 Settings: platform name and general data, visual identity and logo, general and operating parameters, access/security policies, certificate settings, notification preferences, storage parameters. Never expose passwords, API keys or credentials.
- S8 Security: admins only; role/permission based; all checks on server; confirmation for destructive actions; CSRF, IDOR protection; sensitive operations logged; backup files protected and encrypted; a normal admin cannot run superadmin operations; restore, mass delete and critical changes need reinforced confirmation (retype a phrase AND own password).
- S9 Automatic backups: daily, weekly, monthly; frequency, time, retention count, old-backup deletion policy, storage destination, notification on failure/success; run in background without blocking.
- S10 UI: professional, clean, side navigation, sections; tables with search, filter, sort, pagination; status indicators; confirmation dialogs; clear success/error notices; responsive; not overloaded.
- S11 Long operations run in background and show progress and status.

## Current state
> **Documento histórico de diseño.** La fuente de verdad técnica actual es [`docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md). El curso tiene 8 fases y 47 lecciones; el contenido y el banco viven en SQLite (semilla en `src/server/seed/fase-1.json`…`fase-8.json`), y el panel ya está implementado con roles, copias, importación/exportación, auditoría, ajustes y certificados. Lo que sigue describe el diseño con el que se construyó el panel.

## Decisions
- Roles: `student`, `admin`, `superadmin`. First superadmin only via CLI `npm run admin:create -- <email>` (promotes an existing account; prints nothing secret). Permissions are a fixed map role -> permission list in src/server/permissions.js. Only superadmin: roles, delete users, mass operations, backup download/import/restore, security settings.
- User status: `active`, `inactive`, `suspended`. Non-active cannot log in and their sessions end. Nobody can demote/suspend/delete themselves or the last superadmin.
- Password reset: admin generates a one-time link (random token, hashed in DB, 1 h, single use) shown once; the user sets the new password. Admin never sees or sets passwords.
- Content lives in the database: courses (slug, title, description, status draft|published|archived), modules (position, title, weeks, icon, description), lessons (stable `key`, title, short, icon, status, structured fields: objectives[3], explanation HTML, analogy, definition, code, output, warning, diagram HTML, runnable), questions (scope quiz|exercise|exam, JSON with the bank format). Existing keys `fase-N/leccion-M` and URLs stay, so existing progress remains valid. Enrollment = a user with any activity in a course (derived, no new table).
- Seeding: on an empty database the server seeds the current course from versioned seed files generated once from today's lessons and bank. After that the database is the source of truth.
- Admin-authored HTML is trusted only from users with content permission; sanitize on save with an allowlist (no script, event handlers, javascript: URLs, iframes); SVG diagrams must survive.
- Files: a `files` directory under DATA_DIR (default `data/`) holds uploads (logo, lesson images). Everything restorable = SQLite database + that directory.
- Backup: single encrypted file (AES-256-GCM, key from env BACKUP_KEY, or generated once into `DATA_DIR/backup.key` with a clear warning that it must be copied elsewhere; the key is never inside a backup). Contains a manifest (format version, schema version, app version, counts, SHA-256 of every entry), a consistent SQLite snapshot (`VACUUM INTO`) and every file. Restore: decrypt, verify all hashes and `PRAGMA integrity_check`, check schema compatibility, take an automatic safety backup, then swap atomically with a maintenance mode; on any failure the previous state stays. Sessions are cleared after restore. Audit entries made before the restore must not be lost (merge the current audit log into the restored database).
- Background jobs: table `jobs` (type, status queued|running|done|failed, progress 0-100, message, result), executed in the server process without blocking requests (worker_threads for heavy work). Jobs found `running` at startup become `failed`. Scheduler checks every minute.
- Audit: table `audit` with SQLite triggers that abort UPDATE and DELETE, and a hash chain (prev_hash, hash) with a verification action.
- Settings: table `settings` (key, JSON value) with a typed schema and defaults; secrets only from environment variables, never returned by any API.
- Notifications: in-panel table `notifications`; optional webhook URL from env. No e-mail.
- Web: pages under `/admin/*` rendered on the server and guarded (not authenticated -> /cuenta, not authorized -> 404). API under `/api/admin/*` through the existing `route()` wrapper extended with a permission option. Destructive endpoints require `{ confirm, password }` checked on the server.

## Work packages
- A Foundation: schema + migrations, roles/status, permissions, admin guards, audit, settings store, jobs runner, content in DB + seed + public site reading from DB (identical behaviour), admin CLI, admin layout (side nav, table/dialog/toast components and client helpers) with placeholder-free empty sections added by later packages.
- B Backups: backup/restore/import/schedule/retention/notifications + pages.
- C Users and dashboard.
- D Content management, certificates, inconsistencies.
- E Export/import and settings UI (incl. logo upload, applied to site and certificate).

## Foundation contracts

Everything B-E build on. Server code is in `src/server/`; comments in Spanish, UI text in Spanish.

### Add things without editing shared files
- Admin page: `src/pages/admin/<name>.astro`, starting with
  `const user = adminPage(Astro, 'x.view'); if (user instanceof Response) return user;`
  then `<AdminLayout title="..." user={user}>`. `adminPage` and the services come from `server/app.js`.
- Menu entry: `src/admin/nav/NN-name.js` exporting `{ href, label, icon, permission, order }`
  (icons: `src/lib/icons.js`). Orders in use: 0 Inicio, 80 Auditoría.
- API: `src/pages/api/admin/**.js`: `export const POST = route(handler, options)`. No `prerender` flag needed.
- Server startup (job types, schedules, extra settings): `src/server/plugins/<name>.js`,
  `export default function ({ db, config, content, settings, audit, users, jobs, service, maintenance }) {}`.
  Loaded once by `app.js`.
- Dashboard (C) replaces `src/pages/admin/index.astro`.

### route(handler, options) (`server/http.js`)
- Options: `permission`, `auth` (default true), `body` (true JSON | false | `'raw'` Buffer | `'stream'`;
  raw/stream require `application/octet-stream`), `maxBytes` (default 20 000: raise it for content and uploads;
  with `'stream'` only content-length is checked, so count the bytes yourself), `confirm` (phrase or `(context) => phrase`:
  body must carry `confirm` and the actor's own `password`; the password is removed before the handler).
- Handler gets `{ context, user, data, ip, audit }`; returns an object (JSON) or a `Response`.
  Errors: `fail(status, message, data)` from `server/errors.js`.
- Non-admins get 404, admins lacking the permission get 403 (audited as `access.denied`).
  `src/middleware.js` also blocks `/admin` and `/api/admin` for non-admins.

### Permissions (`server/permissions.js`, `can(user, name)`)
admin and superadmin: `admin.access`, `dashboard.view`, `users.view|edit|status|reset`,
`content.view|edit|publish`, `certificates.manage`, `backups.view|create|delete|schedule`, `data.export`,
`audit.view`, `settings.view|edit`.
superadmin only: `users.roles|delete|bulk`, `backups.download|import|restore`, `data.import`, `settings.security`.

### Users (`users` from app.js, `server/users.js`)
`get(id)`, `assertCanManage(actor, id)`, `setStatus(actor, id, status)`, `setRole(actor, id, role)`,
`remove(actor, id)`, `endSessions(id)`. They enforce self / last-superadmin rules, and an `admin` cannot touch
`admin` or `superadmin` accounts other than their own. C must call `assertCanManage` before editing or
resetting an account, and audit the action (`target: 'user:<id>'`, which gives the per-user history).
Table `password_resets(token_hash, user_id, created_by, created_at, expires_at, used_at)` is ready and unused;
store `sha256(token)` (`server/passwords.js`: `sha256`, `hashPassword`).

### Audit (`audit` from app.js)
`record({ actor, action, target, result: 'ok'|'denied'|'error', ip, detail })` (inside a handler:
`audit('content.lesson.update', { target: 'lesson:3', detail })`). Never put passwords or tokens in `detail`.
Action names are dotted: `auth.login`, `user.role`, `backup.create`...
`list({ q, action, result, actorId, target, from, to, sort, dir, limit, offset })`, `actions()`, `all()`,
`verify()`, `merge(entries)` (restore: `const keep = audit.all()` before swapping, `audit.merge(keep)` after).
Limit: the hash chain detects edits and gaps, not removal of the newest rows or a full rewrite by someone
with write access to the database file.

### Jobs (`jobs`)
`register(type, async ({ id, payload, createdBy, progress }) => result)`, `enqueue(type, payload, userId) -> id`,
`get(id)`, `list({ type, limit })`, `schedule(name, async (now) => {})` (called every minute),
`inWorker(fn, data, onProgress)` for CPU-heavy work (`fn(data, progress)` is sent as source: it can only use
what it imports itself with `await import('node:...')`). One job runs at a time. Queued jobs survive a restart;
running ones become `failed`. Client: return `{ jobId }` from the action and `admin.js` shows progress;
`GET /api/admin/jobs/:id` -> `{ job: { id, type, status, progress, message, result, ... } }`.

### Settings (`settings`)
`get(key)`, `set(key, value)` (validates, 400 otherwise), `all()`, `define(key, { type: 'string'|'integer'|'boolean',
default, min, max, values, permission })`, `definition(key)`. The API that writes them must check
`definition(key).permission` and audit. Existing: `site.name` (header, admin, PDF), `access.registrationOpen`,
`access.sessionDays`. Secrets only in environment variables.

### Restore hooks
`db` is reloadable: `db.close()`, replace `config.databasePath`, `db.reopen()` (runs migrations). Set
`maintenance.active = true` meanwhile (every request gets 503). Also in B's hands: skip scheduled tasks during
maintenance, delete `sessions`, and note that the running job's row may not exist in the restored database.
Ids must not go backwards either: `const ids = readIdentifiers(db)` before swapping, `keepIdentifiers(db, ids)` after.
`SCHEMA_VERSION`, `schemaVersion(db)`, `transaction(db, fn)` come from `server/db.js`. `config` has `dataDir`,
`databasePath`, `filesDir` (created by whoever first writes to it; nothing serves it over HTTP yet: E adds that).

### Content (`content`, `server/content.js`)
- Public (published only): `publishedTree()` -> courses -> modules `{ id, slug, number, title, weeks, icon,
  description, examKey, hasExam, path, examPath, lessons: [{ rowId, key, title, short, icon, number, runnable, path }] }`;
  `publishedLesson(key)`, `publishedQuestions(key, 'quiz'|'exercise')`, `publishedExam(examKey)` (answers included).
- Admin: `listCourses`, `getCourse(id)`, `createCourse`, `updateCourse`, `setCourseStatus`, `createModule`,
  `updateModule`, `deleteModule`, `getLesson(id)`, `createLesson`, `updateLesson`, `setLessonStatus`,
  `deleteLesson`, `getExam(moduleId)`, `setQuestions(scope, ownerId, list)`, `validateQuestion`.
  They validate and sanitise (`server/sanitize.js`) but do not audit: the API handler does.
  Lesson keys and module slugs never change. A deleted lesson's key is retired forever (`retired_lesson_keys`, filled by a
  trigger): `createLesson` answers 409, so D should suggest a new slug. Ordering is the `position` column.

### Schema (version 3, `server/db.js`; add migrations at the end, never edit published ones)
- users(AUTOINCREMENT ids, never reused; +role, status, last_login_at), sessions, password_resets, attempts(target = lesson key or exam key;
  items = [{ id: question id, order }]), completions(lesson_id = lesson key)
- certificates(code, user_id, course_id, name, issued_at, course_title, lesson_count, exam_count, revoked_at),
  unique per user and course. Title and counts are frozen at issue (or by migration 3 / first seeding for older ones);
  never compute them from current content. D revokes by setting `revoked_at` (verification then fails and it is not reissued).
- courses(slug, title, description, status, position), modules(course_id, slug, exam_key, position, title, weeks,
  icon, description), lessons(module_id, key, position, status, title, short, icon, objectives, explanation,
  analogy, definition, code, output, warning, diagram, runnable), questions(scope, lesson_id, module_id, position, data)
- audit, settings(key, value JSON), jobs, notifications(at, level info|success|error, title, body, read_at)
  (table only: B writes and shows them).

### Shared UI
- `components/admin/DataTable.astro` + `lib/table.js` (`tableQuery(Astro.url, { sortable, filters, pageSize })`,
  `paginate(rows, query, { search })`, `withParams`). State lives in the address; works without JavaScript.
  Cell shapes are documented in the component.
- `scripts/admin.js`: `api`, `toast(msg, 'ok'|'bad')`, `flash`, `dialog({ title, message, fields, phrase,
  password, danger, submit })`, `watchJob(id)`. Declarative buttons: `data-action` (+ `data-method`, `data-body`,
  `data-title`, `data-message`, `data-phrase`, `data-password`, `data-danger`, `data-success`, `data-reload="false"`).
  A response `{ message, ok }` sets the notice; `{ jobId }` follows the job (put a `<div data-job-status>` in the page).
- Styles: `styles/admin.css` (`.stats/.stat`, `.badge-state.ok|bad|off`, `.row-actions`, `button.danger`, `.modal`).

### Tests
`tests/helpers/server.js` `startServer(port, env)` runs the built server on a temp database (ports used: 4494-4499);
`tests/helpers/seed.js` gives the seeded course. Never use `data/` or port 4400.
