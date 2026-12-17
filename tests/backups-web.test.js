// Las copias contra el servidor compilado: permisos, confirmaciones, descarga, importación y restauración.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { startServer } from './helpers/server.js';

let server;
let call;
before(async () => {
  server = await startServer(4510, { BACKUP_KEY: 'clave-del-servidor-de-prueba', NOTIFY_WEBHOOK_URL: '' });
  call = server.call;
});
after(() => server?.stop());

const sql = (statement, ...args) => {
  const db = new DatabaseSync(server.database);
  db.exec('PRAGMA busy_timeout = 5000');
  try {
    return db.prepare(statement).all(...args);
  } finally {
    db.close();
  }
};
const password = 'clave-segura-1';
async function signUp(email, role = 'student') {
  const response = await call('/api/auth/register', { body: { name: 'Ana Pérez', email, password } });
  assert.equal(response.status, 200, JSON.stringify(response.data));
  if (role !== 'student') sql('UPDATE users SET role = ? WHERE email = ?', role, email);
  return response.cookie.split(';')[0];
}
async function finish(jobId, cookie) {
  for (let i = 0; i < 200; i++) {
    const { data } = await call(`/api/admin/jobs/${jobId}`, { cookie });
    if (data.job?.status === 'done' || data.job?.status === 'failed') return data.job;
    await new Promise((ok) => setTimeout(ok, 100));
  }
  throw new Error('la tarea no terminó');
}
const json = { 'content-type': 'application/json' };
let boss;
let admin;
let student;

test('only the right roles reach each operation', async () => {
  boss = await signUp('jefa@example.com', 'superadmin');
  admin = await signUp('admin@example.com', 'admin');
  student = await signUp('alumna@example.com');
  for (const path of ['/admin/copias', '/api/admin/backups']) assert.equal((await call(path, { cookie: student })).status, 404, path);
  assert.equal((await call('/admin/copias')).status, 302);
  const page = await call('/admin/copias', { cookie: admin });
  assert.equal(page.status, 200);
  assert.match(page.text, /Todavía no hay copias/);
  assert.match(page.text, /href="\/admin\/copias"/);
  assert.ok(!page.text.includes('Importar una copia'));
  assert.equal((await call('/api/admin/backups/import', { cookie: admin, method: 'POST', body: 'x', headers: { 'content-type': 'application/octet-stream' } })).status, 403);
  assert.equal((await call('/api/admin/backups/1/restore', { cookie: admin, body: { confirm: 'RESTAURAR', password } })).status, 403);
  assert.equal((await call('/api/admin/backups/1/download', { cookie: admin })).status, 403);
  assert.equal((await call('/api/admin/backups/schedule', { cookie: admin, body: { directory: 'otra' } })).status, 403);
  assert.equal((await call('/admin/copias', { cookie: boss })).status, 200);
});

let created;
test('a manual backup runs in the background and shows up in the history', async () => {
  mkdirSync(join(server.folder, 'files'), { recursive: true });
  writeFileSync(join(server.folder, 'files', 'logo.png'), 'PNG');
  const start = await call('/api/admin/backups', { cookie: admin, body: {} });
  assert.equal(start.status, 200, JSON.stringify(start.data));
  created = start.data.id;
  const job = await finish(start.data.jobId, admin);
  assert.equal(job.status, 'done', job.message);
  const page = await call('/admin/copias', { cookie: admin });
  assert.match(page.text, /Correcta/);
  assert.match(page.text, /Manual/);
  const detail = await call(`/admin/copias/${created}`, { cookie: admin });
  assert.equal(detail.status, 200);
  assert.match(detail.text, /Archivos subidos/);
  assert.ok(!detail.text.includes('Restaurar esta copia'));
  assert.equal((await call('/admin/copias/999', { cookie: admin })).status, 404);
  assert.equal(sql("SELECT result FROM audit WHERE action = 'backup.create'")[0].result, 'ok');
});

test('download is for superadmins and the file is encrypted', async () => {
  const response = await call(`/api/admin/backups/${created}/download`, { cookie: boss });
  assert.equal(response.status, 200);
  assert.match(response.type, /octet-stream/);
  assert.ok(!response.data.includes('ana@example.com'));
  assert.ok(!response.data.includes('SQLite format'));
  assert.equal(sql("SELECT COUNT(*) AS n FROM audit WHERE action = 'backup.download'")[0].n, 1);
  assert.equal((await call('/api/admin/backups/999/download', { cookie: boss })).status, 404);
  globalThis.exported = response.data;
});

test('deleting needs the phrase and the own password', async () => {
  const other = await call('/api/admin/backups', { cookie: boss, body: {} });
  await finish(other.data.jobId, boss);
  const url = `/api/admin/backups/${other.data.id}`;
  assert.equal((await call(url, { cookie: admin, method: 'DELETE', body: {} })).status, 400);
  assert.equal((await call(url, { cookie: admin, method: 'DELETE', body: { confirm: 'ELIMINAR', password: 'mala-clave-99' } })).status, 403);
  const folder = join(server.folder, 'backups');
  const before = readdirSync(folder).length;
  assert.equal((await call(url, { cookie: admin, method: 'DELETE', body: { confirm: 'ELIMINAR', password } })).status, 200);
  assert.equal(readdirSync(folder).length, before - 1);
  assert.equal((await call(url, { cookie: admin, method: 'DELETE', body: { confirm: 'ELIMINAR', password } })).status, 404);
});

test('import, check, restore: data and files come back and everyone is signed out', async () => {
  // Estado "estropeado" después de la copia: una cuenta nueva y un archivo cambiado.
  const late = await signUp('tardia@example.com');
  writeFileSync(join(server.folder, 'files', 'logo.png'), 'CAMBIADO');
  sql("INSERT OR REPLACE INTO settings VALUES ('site.name', '\"Otro\"')");
  const lateId = sql("SELECT id FROM users WHERE email = 'tardia@example.com'")[0].id;

  const octet = { 'content-type': 'application/octet-stream' };
  const bad = await call('/api/admin/backups/import', { cookie: boss, method: 'POST', body: 'esto no es una copia', headers: octet });
  assert.equal(bad.status, 400);
  assert.equal((await call('/api/admin/backups/import', { cookie: boss, method: 'POST', body: '{}', headers: json })).status, 415);

  // Quitamos la copia local y la importamos como si viniera de otra instalación.
  const del = await call(`/api/admin/backups/${created}`, { cookie: boss, method: 'DELETE', body: { confirm: 'ELIMINAR', password } });
  assert.equal(del.status, 200);
  const imported = await fetch(`${server.base}/api/admin/backups/import`, {
    method: 'POST', headers: { ...octet, cookie: boss }, body: globalThis.exported,
  }).then((r) => r.json());
  assert.ok(imported.jobId, JSON.stringify(imported));
  assert.equal((await finish(imported.jobId, boss)).status, 'done');
  const detail = await call(`/admin/copias/${imported.id}`, { cookie: boss });
  assert.match(detail.text, /Importada/);
  assert.match(detail.text, /Restaurar esta copia/);
  assert.match(detail.text, /data-restore/);
  const check = await call(`/api/admin/backups/${imported.id}/verify`, { cookie: boss, body: {} });
  assert.equal((await finish(check.data.jobId, boss)).status, 'done');

  // Confirmación reforzada.
  const url = `/api/admin/backups/${imported.id}/restore`;
  assert.equal((await call(url, { cookie: boss, body: {} })).status, 400);
  assert.equal((await call(url, { cookie: boss, body: { confirm: 'restaurar', password } })).status, 400);
  assert.equal((await call(url, { cookie: boss, body: { confirm: 'RESTAURAR', password: 'mala-clave-99' } })).status, 403);
  assert.equal(sql("SELECT COUNT(*) AS n FROM audit WHERE action = 'backup.restore'")[0].n, 0);

  const start = await call(url, { cookie: boss, body: { confirm: 'RESTAURAR', password } });
  assert.equal(start.status, 200, JSON.stringify(start.data));
  // Se espera a que acabe leyendo la base: el servidor responde 503 y luego 401 (sesiones cerradas).
  let job;
  for (let i = 0; i < 300 && job?.status !== 'done' && job?.status !== 'failed'; i++) {
    await new Promise((ok) => setTimeout(ok, 100));
    job = sql('SELECT * FROM jobs WHERE id = ?', start.data.jobId)[0];
  }
  assert.equal(job.status, 'done', job.message);
  assert.equal(sql("SELECT COUNT(*) AS n FROM users WHERE email = 'tardia@example.com'")[0].n, 0);
  assert.equal((await call('/api/me', { cookie: boss })).data.user, null);
  assert.equal((await call('/api/admin/jobs/1', { cookie: boss })).status, 401);
  assert.equal(sql("SELECT value FROM settings WHERE key = 'site.name'").length, 0);
  assert.equal(readFileText('logo.png'), 'PNG');
  // El id de la cuenta posterior no se reutiliza.
  const again = await signUp('nueva@example.com');
  assert.ok(sql("SELECT id FROM users WHERE email = 'nueva@example.com'")[0].id > lateId);
  assert.ok(again);
  // Quién y cuándo, y la copia previa automática.
  const audit = sql("SELECT actor_email, result FROM audit WHERE action = 'backup.restore'");
  assert.deepEqual(audit.map((a) => `${a.actor_email} ${a.result}`), ['jefa@example.com ok']);
  assert.equal(sql('SELECT actor_email, result FROM restores')[0].actor_email, 'jefa@example.com');
  assert.equal(sql("SELECT COUNT(*) AS n FROM backups WHERE origin = 'safety' AND status = 'ok'")[0].n, 1);
  assert.equal(sql("SELECT COUNT(*) AS n FROM audit WHERE action = 'auth.login' OR action = 'user.create' OR action = 'backup.download'")[0].n > 0, true);
  const login = await call('/api/auth/login', { body: { email: 'jefa@example.com', password } });
  assert.equal(login.status, 200);
  boss = login.cookie.split(';')[0];
  const page = await call('/admin/copias', { cookie: boss });
  assert.match(page.text, /Previa a restaurar/);
  assert.match(page.text, /completada/);
});

const readFileText = (name) => (existsSync(join(server.folder, 'files', name)) ? readFileSync(join(server.folder, 'files', name), 'utf8') : null);

test('the schedule is saved by an administrator but the folder only by a superadmin', async () => {
  admin = (await call('/api/auth/login', { body: { email: 'admin@example.com', password } })).cookie.split(';')[0];
  const body = { frequency: 'daily', time: '04:15', retentionCount: 3, notifyFailure: false };
  const saved = await call('/api/admin/backups/schedule', { cookie: admin, body });
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  assert.equal(saved.data.schedule.time, '04:15');
  assert.equal((await call('/api/admin/backups/schedule', { cookie: admin, body: { time: '99:99' } })).status, 400);
  const page = await call('/admin/copias', { cookie: admin });
  assert.match(page.text, /value="04:15"/);
  assert.match(page.text, /Próxima/);
  assert.equal((await call('/api/admin/backups/schedule', { cookie: boss, body: { directory: join(server.folder, 'files', 'x') } })).status, 400);
  assert.equal((await call('/api/admin/backups/schedule', { cookie: boss, body: { frequency: 'off' } })).status, 200);
  assert.equal(sql("SELECT COUNT(*) AS n FROM audit WHERE action = 'backup.schedule'")[0].n, 2);
});

test('F1: a backup from the previous schema imports and restores on the running server', async () => {
  const { olderBackupBytes } = await import('./helpers/backups.js');
  const bytes = process.env.OLD_APCS ? readFileSync(process.env.OLD_APCS) : await olderBackupBytes(server.folder, 'clave-del-servidor-de-prueba');
  const octet = { 'content-type': 'application/octet-stream' };
  const imported = await fetch(`${server.base}/api/admin/backups/import`, { method: 'POST', headers: { ...octet, cookie: boss }, body: bytes }).then((r) => r.json());
  assert.equal((await finish(imported.jobId, boss)).status, 'done');
  const start = await call(`/api/admin/backups/${imported.id}/restore`, { cookie: boss, body: { confirm: 'RESTAURAR', password } });
  assert.equal(start.status, 200, JSON.stringify(start.data));
  let job;
  for (let i = 0; i < 300 && job?.status !== 'done' && job?.status !== 'failed'; i++) {
    await new Promise((ok) => setTimeout(ok, 100));
    try { job = sql('SELECT * FROM jobs WHERE id = ?', start.data.jobId)[0]; } catch { /* base ocupada un instante */ }
  }
  assert.equal(job?.status, 'done', `${job?.status} ${job?.message}\n${server.errors()}`);
  assert.equal(sql("SELECT COUNT(*) AS n FROM users WHERE email = 'vieja@example.com'")[0].n, 1);
  assert.equal(readFileText('viejo.txt'), 'de antes');
  assert.ok(!server.errors().includes('not open'), server.errors());
  // El servidor sigue usable: la base está abierta y las comprobaciones responden.
  assert.equal((await call('/api/me')).status, 200);
  assert.equal((await call('/api/auth/login', { body: { email: 'vieja@example.com', password: 'x' } })).status, 401);
  assert.equal(sql('SELECT COUNT(*) AS n FROM audit')[0].n > 0, true);
});

test('F2: changing the backup folder needs the phrase and the own password', async () => {
  const dir = join(server.folder, 'destino');
  const url = '/api/admin/backups/schedule';
  const octetFree = { directory: dir };
  const login = await call('/api/auth/register', { body: { name: 'Otra Jefa', email: 'otra@example.com', password } });
  sql("UPDATE users SET role = 'superadmin' WHERE email = 'otra@example.com'");
  const cookie = login.cookie.split(';')[0];
  assert.equal((await call(url, { cookie, body: octetFree })).status, 400);
  assert.equal((await call(url, { cookie, body: { ...octetFree, confirm: 'CAMBIAR SEGURIDAD', password: 'mala-clave-99' } })).status, 403);
  assert.equal((await call(url, { cookie, body: { ...octetFree, confirm: 'CAMBIAR SEGURIDAD', password } })).status, 200);
  // Sin cambiar la carpeta no hace falta (el formulario la reenvía tal cual).
  assert.equal((await call(url, { cookie, body: { directory: dir, frequency: 'off' } })).status, 200);
  assert.equal((await call(url, { cookie, body: { directory: '' } })).status, 400);
});
