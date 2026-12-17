// Copias de seguridad contra una base y unos archivos reales: ida y vuelta, fallos y programación.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, rmSync, truncateSync, statSync, writeFileSync, writeSync, readSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { SCHEMA_VERSION } from '../src/server/db.js';
import { world, snapshot } from './helpers/backups.js';
import { root } from './helpers/server.js';

const rejects = (action, status) => assert.rejects(async () => action(), (error) => error.status === status);

async function withWorld(run, options) {
  const w = world(options);
  try {
    await run(w);
  } finally {
    await w.jobs.idle();
    w.close();
  }
}

/** Crea datos, hace una copia y devuelve su fila. */
async function backup(w, extra = {}) {
  const { id, jobId } = w.backups.create({ actor: w.boss, ...extra });
  await w.jobs.idle();
  assert.equal(w.jobs.get(jobId).status, 'done', w.jobs.get(jobId).message);
  return w.backups.get(id);
}

function destroy(w) {
  w.db.exec('DELETE FROM completions; DELETE FROM certificates; DELETE FROM attempts');
  w.db.prepare("DELETE FROM users WHERE email = 'ana@example.com'").run();
  w.db.exec("UPDATE lessons SET title = 'Roto' WHERE key = 'fase-1/leccion-1'");
  w.settings.set('site.name', 'Otro nombre');
  rmSync(join(w.config.filesDir, 'logo.png'));
  writeFileSync(join(w.config.filesDir, 'intruso.txt'), 'sobra');
  writeFileSync(join(w.config.filesDir, 'lecciones', 'foto.png'), 'cambiada');
}

async function restore(w, id) {
  const jobId = w.backups.restore(id, w.boss, '::1');
  await w.jobs.idle();
  return w.jobs.get(jobId);
}

test('full round trip: back up, destroy, restore and verify database and files', () => withWorld(async (w) => {
  const before = snapshot(w);
  const row = await backup(w);
  assert.equal(row.status, 'ok');
  assert.equal(row.origin, 'manual');
  assert.ok(row.size > 0 && row.durationMs >= 0);
  assert.equal(row.validation.manifest.schemaVersion, SCHEMA_VERSION);
  assert.equal(row.validation.manifest.counts.files, 2);
  assert.equal(row.validation.manifest.counts.users, 2);
  // Cifrado: nada legible, ni la clave.
  const bytes = readFileSync(w.backups.filePath(row.id));
  for (const secret of ['ana@example.com', 'SQLite format 3', 'PNG-logo', w.env.BACKUP_KEY]) assert.ok(!bytes.includes(secret), secret);

  destroy(w);
  const late = w.addUser('tardia@example.com');
  w.audit.record({ actor: w.boss, action: 'user.create', target: `user:${late.id}` });
  const auditBefore = w.audit.all().length;
  w.db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run('x', w.boss.id, Date.now() + 1e9);

  const job = await restore(w, row.id);
  assert.equal(job.status, 'done', job.message);
  assert.deepEqual(snapshot(w), before);
  assert.equal(w.maintenance.active, false);
  assert.equal(w.db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n, 0);
  // La auditoría anterior a la restauración sigue ahí y la cadena es válida.
  assert.ok(w.audit.verify().ok);
  assert.ok(w.audit.all().length > auditBefore);
  assert.equal(w.audit.list({ action: 'user.create' }).total, 1);
  assert.equal(w.audit.list({ action: 'backup.restore', result: 'ok' }).total, 1);
  // Quién y cuándo, y una copia de seguridad previa.
  const [record] = w.backups.restores();
  assert.equal(record.actorEmail, w.boss.email);
  assert.equal(record.result, 'ok');
  assert.ok(record.at > 0);
  const safety = w.backups.list().find((b) => b.origin === 'safety');
  assert.equal(safety.status, 'ok');
  assert.equal(record.safetyFile, safety.file);
  // El historial sobrevive y los ids no retroceden.
  assert.equal(w.backups.get(row.id).status, 'ok');
  assert.ok(w.addUser('nueva@example.com').id > late.id);
  // La copia previa permite volver al estado destruido.
  assert.equal((await restore(w, safety.id)).status, 'done');
  assert.equal(w.db.prepare("SELECT title FROM lessons WHERE key = 'fase-1/leccion-1'").get().title, 'Roto');
  assert.ok(existsSync(join(w.config.filesDir, 'intruso.txt')));
  assert.deepEqual(leftovers(w), []);
}));

/** Restos temporales que no deberían quedar. */
const leftovers = (w) => [
  ...readdirSync(w.folder).filter((n) => n.includes('restore') || n === 'backup-tmp' && readdirSync(join(w.folder, n)).length),
  ...readdirSync(w.backups.directory()).filter((n) => !n.endsWith('.apcs')),
];

/** Altera un byte del archivo. */
function flip(path, at) {
  const file = openSync(path, 'r+');
  const byte = Buffer.alloc(1);
  readSync(file, byte, 0, 1, at);
  byte[0] ^= 0xff;
  writeSync(file, byte, 0, 1, at);
  closeSync(file);
}

for (const [name, damage, message] of [
  ['tampered', (path) => flip(path, Math.floor(statSync(path).size / 2)), /dañado|alterado/],
  ['tampered at the end', (path) => flip(path, statSync(path).size - 1), /dañado|alterado/],
  ['truncated', (path) => truncateSync(path, Math.floor(statSync(path).size / 2)), /dañado|alterado|incompleto/],
  ['emptied', (path) => truncateSync(path, 10), /no es una copia|incompleto/],
  ['not a backup', (path) => writeFileSync(path, 'x'.repeat(500)), /no es una copia/],
]) {
  test(`a ${name} file is rejected and nothing changes`, () => withWorld(async (w) => {
    const row = await backup(w);
    damage(w.backups.filePath(row.id));
    destroy(w);
    const current = snapshot(w);
    const job = await restore(w, row.id);
    assert.equal(job.status, 'failed');
    assert.match(job.message, message);
    assert.deepEqual(snapshot(w), current);
    assert.equal(w.maintenance.active, false);
    assert.equal(w.backups.restores()[0].result, 'error');
    assert.equal(w.audit.list({ action: 'backup.restore', result: 'error' }).total, 1);
    assert.deepEqual(leftovers(w), []);
  }));
}

test('a backup made with another key is rejected', () => withWorld(async (w) => {
  const row = await backup(w);
  w.env.BACKUP_KEY = 'otra-clave-completamente-distinta';
  const current = snapshot(w);
  const job = await restore(w, row.id);
  assert.equal(job.status, 'failed');
  assert.match(job.message, /clave/);
  assert.deepEqual(snapshot(w), current);
}));

test('a backup from a newer schema is incompatible', () => withWorld(async (w) => {
  w.db.exec(`PRAGMA user_version = ${SCHEMA_VERSION + 1}`);
  const { id, jobId } = w.backups.create({ actor: w.boss });
  await w.jobs.idle();
  assert.equal(w.jobs.get(jobId).status, 'failed');
  assert.match(w.jobs.get(jobId).message, /versión más nueva/);
  assert.equal(w.backups.get(id).status, 'failed');
}));

for (const point of ['safety-done', 'database-swapped', 'files-moved', 'files-swapped']) {
  test(`a failure at "${point}" leaves the previous state intact`, () => withWorld(async (w) => {
    const row = await backup(w);
    destroy(w);
    const current = snapshot(w);
    w.hooks.step = (step) => { if (step === point) throw new Error('corte forzado'); };
    const job = await restore(w, row.id);
    assert.equal(job.status, 'failed');
    assert.match(job.message, /corte forzado/);
    assert.deepEqual(snapshot(w), current);
    assert.equal(w.maintenance.active, false);
    assert.equal(w.backups.restores()[0].result, 'error');
    assert.ok(w.audit.verify().ok);
    assert.deepEqual(leftovers(w), []);
  }));
}

test('a restore cut by a process crash is undone at the next start', () => withWorld(async (w) => {
  const row = await backup(w);
  destroy(w);
  const current = snapshot(w);
  w.db.close();
  const crash = spawnSync(process.execPath, ['tests/helpers/backups-crash.js', w.folder, String(row.id)], { cwd: root, encoding: 'utf8' });
  assert.equal(crash.status, 7, crash.stderr);
  // Un arranque nuevo: objetos nuevos sobre los mismos archivos.
  const next = w.restart();
  next.backups.recover();
  assert.deepEqual(snapshot(next), current);
  assert.deepEqual(leftovers(next), []);
  assert.equal(next.audit.list({ action: 'backup.restore', result: 'error' }).total, 1);
  assert.equal(next.backups.notifications()[0].level, 'error');
}));

test('a job interrupted by a restart is flagged incomplete and a lost file too', () => withWorld(async (w) => {
  const row = await backup(w);
  w.db.prepare("INSERT INTO backups (file, directory, origin, status, created_at) VALUES ('a.apcs', ?, 'manual', 'running', 1)").run(w.backups.directory());
  w.restart().backups.recover();
  assert.equal(w.backups.list().find((b) => b.file === 'a.apcs').status, 'incomplete');
  rmSync(w.backups.filePath(row.id));
  const lost = w.backups.get(row.id);
  assert.equal(lost.status, 'incomplete');
  assert.match(lost.message, /no está/);
}));

test('delete removes the file and the entry', () => withWorld(async (w) => {
  const row = await backup(w);
  const path = w.backups.filePath(row.id);
  w.backups.remove(row.id, w.boss);
  assert.ok(!existsSync(path));
  assert.equal(w.backups.list().length, 0);
  assert.equal(w.audit.list({ action: 'backup.delete' }).total, 1);
  await rejects(() => w.backups.remove(row.id, w.boss), 404);
}));

test('an exported backup can be imported, validated and restored', () => withWorld(async (w) => {
  const before = snapshot(w);
  const row = await backup(w);
  const bytes = readFileSync(w.backups.filePath(row.id));
  await rejects(() => w.backups.importStream(Readable.from([bytes]), w.boss), 409);
  w.backups.remove(row.id, w.boss);
  destroy(w);
  const { id, jobId } = await w.backups.importStream(Readable.from([bytes.subarray(0, 100), bytes.subarray(100)]), w.boss);
  await w.jobs.idle();
  assert.equal(w.jobs.get(jobId).status, 'done', w.jobs.get(jobId).message);
  const imported = w.backups.get(id);
  assert.equal(imported.origin, 'imported');
  assert.equal(imported.validation.manifest.counts.users, 2);
  assert.equal((await restore(w, id)).status, 'done');
  assert.deepEqual(snapshot(w), before);

  await rejects(() => w.backups.importStream(Readable.from([Buffer.from('cualquier cosa')]), w.boss), 400);
  await rejects(() => w.backups.importStream(Readable.from([bytes]), w.boss, { maxBytes: 100 }), 413);
  const broken = Buffer.from(bytes);
  broken[broken.length - 20] ^= 1;
  const bad = await w.backups.importStream(Readable.from([broken]), w.boss);
  await w.jobs.idle();
  assert.equal(w.jobs.get(bad.jobId).status, 'failed');
  assert.equal(w.backups.get(bad.id).status, 'failed');
}));

test('the key is generated once in DATA_DIR, outside the backup, when BACKUP_KEY is missing', () => withWorld(async (w) => {
  assert.equal(w.backups.keyInfo().source, 'file');
  const row = await backup(w);
  const key = readFileSync(join(w.folder, 'backup.key'), 'utf8').trim();
  assert.equal(key.length, 64);
  assert.ok(!readFileSync(w.backups.filePath(row.id)).includes(key));
  await backup(w);
  assert.equal(readFileSync(join(w.folder, 'backup.key'), 'utf8').trim(), key);
}, { key: null }));

test('the destination can be changed but never inside the files directory', () => withWorld(async (w) => {
  const other = join(w.folder, 'otra carpeta');
  w.backups.saveSchedule({ directory: other }, { ...w.boss });
  assert.equal((await backup(w)).directory, other);
  assert.equal(readdirSync(other).length, 1);
  await rejects(() => w.backups.saveSchedule({ directory: join(w.config.filesDir, 'x') }, w.boss), 400);
  await rejects(() => w.backups.saveSchedule({ directory: join(w.folder, 'tercera') }, w.admin), 403);
  w.backups.saveSchedule({ directory: other, retentionCount: 9 }, w.admin);
  mkdirSync(w.config.filesDir, { recursive: true });
}));

test('schedule values are validated and only saved all together', () => withWorld(async (w) => {
  w.backups.saveSchedule({ frequency: 'weekly', time: '04:30', weekday: 2, retentionCount: 3 }, w.admin);
  assert.equal(w.settings.get('backups.schedule.time'), '04:30');
  for (const bad of [{ time: '24:00' }, { time: '4' }, { frequency: 'hourly' }, { retentionCount: 0 }, { day: 31 }, { retentionPolicy: 'x' }]) {
    await rejects(() => w.backups.saveSchedule({ frequency: 'daily', ...bad }, w.admin), 400);
  }
  assert.equal(w.settings.get('backups.schedule.frequency'), 'weekly');
  assert.equal(w.audit.list({ action: 'backup.schedule' }).total, 1);
}));

const at = (day, hour, minute = 0) => new Date(2026, 0, day, hour, minute).getTime();

for (const [frequency, extra, quiet, due] of [
  // 1 de enero de 2026 es jueves.
  ['daily', {}, [at(1, 12), at(2, 2, 59)], [at(2, 3), at(3, 3, 1)]],
  ['weekly', { weekday: 1 }, [at(1, 12), at(5, 2, 59)], [at(5, 3), at(12, 3)]],
  ['monthly', { day: 15 }, [at(1, 12), at(15, 2, 59)], [at(15, 3), at(31 + 15, 3)]],
]) {
  test(`a ${frequency} schedule runs once per slot`, () => withWorld(async (w) => {
    w.clock.now = at(1, 10);
    w.backups.saveSchedule({ frequency, time: '03:00', ...extra }, w.admin);
    const count = () => w.backups.list().filter((b) => b.origin === 'scheduled').length;
    for (const time of quiet) {
      w.clock.now = time;
      w.backups.tick(time);
    }
    assert.equal(count(), 0);
    for (const [i, time] of due.entries()) {
      w.clock.now = time;
      w.backups.tick(time);
      w.backups.tick(time + 60_000);
      await w.jobs.idle();
      assert.equal(count(), i + 1);
    }
  }));
}

test('the scheduler does nothing during maintenance', () => withWorld(async (w) => {
  w.clock.now = at(1, 10);
  w.backups.saveSchedule({ frequency: 'daily', time: '03:00' }, w.admin);
  w.maintenance.active = true;
  w.backups.tick(at(2, 4));
  assert.equal(w.backups.list().length, 0);
  w.maintenance.active = false;
}));

test('retention keeps the newest scheduled backups; the policy decides what else goes', () => withWorld(async (w) => {
  const manual = await backup(w);
  w.backups.saveSchedule({ retentionCount: 2 }, w.admin);
  const made = [];
  for (let i = 0; i < 3; i++) made.push(await backup(w, { origin: 'scheduled' }));
  assert.deepEqual(w.backups.list().map((b) => b.id), [made[2].id, made[1].id, manual.id]);
  assert.equal(readdirSync(w.backups.directory()).length, 3);
  w.backups.saveSchedule({ retentionPolicy: 'none' }, w.admin);
  await backup(w, { origin: 'scheduled' });
  assert.equal(w.backups.list().length, 4);
  w.backups.saveSchedule({ retentionPolicy: 'all', retentionCount: 1 }, w.admin);
  const last = await backup(w);
  assert.deepEqual(w.backups.list().map((b) => b.id), [last.id]);
}));

test('success and failure are notified in the panel and to the webhook', () => withWorld(async (w) => {
  await backup(w);
  assert.equal(w.backups.notifications()[0].level, 'success');
  w.settings.set('backups.directory', join(w.config.filesDir, 'dentro'));
  w.backups.create({ actor: w.boss });
  await w.jobs.idle();
  const [note] = w.backups.notifications();
  assert.equal(note.level, 'error');
  assert.equal(note.readAt, null);
  assert.deepEqual(w.sent.map((s) => [s.url, s.body.level]), [['https://hooks.example/x', 'success'], ['https://hooks.example/x', 'error']]);
  w.backups.markRead();
  assert.ok(w.backups.notifications()[0].readAt);
  w.settings.set('backups.directory', '');
  w.settings.set('backups.notify.success', false);
  await backup(w);
  assert.equal(w.sent.length, 2);
}));

// ---- Correcciones tras la verificación independiente ----

/** Una copia real hecha por la versión anterior: esquema 3, sin las tablas de copias. */
async function olderBackup(w) {
  const { DatabaseSync } = await import('node:sqlite');
  const { migrate } = await import('../src/server/db.js');
  const { backupWorker } = await import('../src/server/backup-worker.js');
  const old = join(w.folder, 'viejo');
  mkdirSync(join(old, 'files'), { recursive: true });
  const db = new DatabaseSync(join(old, 'course.db'));
  db.exec('PRAGMA foreign_keys = ON');
  migrate(db, 3);
  db.prepare("INSERT INTO users (email, name, password, created_at) VALUES ('vieja@example.com', 'Vieja', 'x:y', 1)").run();
  db.prepare("INSERT INTO settings VALUES ('site.name', '\"Academia vieja\"')").run();
  db.close();
  writeFileSync(join(old, 'files', 'viejo.txt'), 'de antes');
  const target = join(old, 'copia.apcs');
  await w.jobs.inWorker(backupWorker, {
    op: 'pack', staging: join(old, 'stage'), target, databasePath: join(old, 'course.db'), filesDir: join(old, 'files'),
    maxSchema: 3, appVersion: '0.0.0', createdAt: Date.now(), secret: w.env.BACKUP_KEY,
  });
  return readFileSync(target);
}

test('a backup made by an older schema restores into the current one', () => withWorld(async (w) => {
  const bytes = await olderBackup(w);
  const { id, jobId } = await w.backups.importStream(Readable.from([bytes]), w.boss);
  await w.jobs.idle();
  assert.equal(w.jobs.get(jobId).status, 'done', w.jobs.get(jobId).message);
  assert.equal(w.backups.get(id).validation.manifest.schemaVersion, 3);
  const job = await restore(w, id);
  assert.equal(job.status, 'done', job.message);
  assert.equal(w.db.prepare('SELECT COUNT(*) AS n FROM users WHERE email = ?').get('vieja@example.com').n, 1);
  assert.equal(w.db.prepare('PRAGMA user_version').get().user_version, SCHEMA_VERSION);
  assert.equal(readFileSync(join(w.config.filesDir, 'viejo.txt'), 'utf8'), 'de antes');
  assert.ok(w.audit.verify().ok);
  assert.equal(w.backups.restores()[0].result, 'ok');
  assert.equal(w.backups.get(id).status, 'ok');
  assert.equal(w.maintenance.active, false);
}));

test('verifying with the wrong key does not mark a good file as failed', () => withWorld(async (w) => {
  const row = await backup(w);
  w.env.BACKUP_KEY = 'otra-clave-completamente-distinta';
  const jobId = w.backups.verify(row.id, w.boss);
  await w.jobs.idle();
  assert.equal(w.jobs.get(jobId).status, 'failed');
  assert.match(w.jobs.get(jobId).message, /no se pudo descifrar con la clave actual/);
  assert.equal(w.backups.get(row.id).status, 'ok');
  assert.ok(w.backups.get(row.id).validation);
}));

test('the backup folder must be a safe, real directory', () => withWorld(async (w) => {
  const bad = [
    'relativa', '../fuera', join(w.folder, 'backup-tmp'), join(w.folder, 'backup-tmp', 'x'), w.folder, w.config.filesDir,
    join(w.config.filesDir, 'x'), join(w.folder, 'course.db'), resolve('/'), `${w.config.databasePath}.restore-new`,
  ];
  for (const directory of bad) await rejects(() => w.backups.saveSchedule({ directory }, w.boss), 400);
  const fileInTheWay = join(w.folder, 'archivo');
  writeFileSync(fileInTheWay, 'x');
  await rejects(() => w.backups.saveSchedule({ directory: fileInTheWay }, w.boss), 400);
  assert.equal(w.settings.get('backups.directory'), '');
  const good = join(tmpdir(), `curso-destino-${Date.now()}`);
  try {
    w.backups.saveSchedule({ directory: good }, w.boss);
    assert.equal(w.backups.directory(), good);
  } finally {
    rmSync(good, { recursive: true, force: true });
  }
}));

test('a failure mid-swap whose first rollback attempt also fails still ends with an open database and a failed job', () => withWorld(async (w) => {
  const row = await backup(w);
  destroy(w);
  const current = snapshot(w);
  let rollbackTries = 0;
  w.hooks.step = (step) => {
    if (step === 'files-moved') throw new Error('corte forzado');
    if (step === 'rollback' && rollbackTries++ === 0) throw Object.assign(new Error('EPERM simulado'), { code: 'EPERM' });
  };
  const job = await restore(w, row.id);
  assert.equal(job.status, 'failed');
  assert.match(job.message, /corte forzado/);
  assert.ok(rollbackTries >= 2);
  assert.deepEqual(snapshot(w), current);
  assert.equal(w.maintenance.active, false);
  assert.ok(w.audit.verify().ok);
  assert.equal(w.db.prepare('SELECT COUNT(*) AS n FROM users').get().n > 0, true);
}));

test('a failure while reopening the restored database rolls back and keeps the previous state', () => withWorld(async (w) => {
  const row = await backup(w);
  destroy(w);
  const current = snapshot(w);
  w.hooks.step = (step) => { if (step === 'reopening') throw new Error('no abre'); };
  const job = await restore(w, row.id);
  assert.equal(job.status, 'failed');
  assert.deepEqual(snapshot(w), current);
  assert.equal(w.maintenance.active, false);
}));
