// Un mundo completo en una carpeta temporal: base real, archivos, cuentas, avance y servicio de copias.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openReloadable } from '../../src/server/db.js';
import { createService } from '../../src/server/service.js';
import { seedContent } from '../../src/server/content.js';
import { createSettings } from '../../src/server/settings.js';
import { createAudit } from '../../src/server/audit.js';
import { createJobs } from '../../src/server/jobs.js';
import { createBackups } from '../../src/server/backup.js';

export const KEY = 'clave-de-prueba-bastante-larga';

export function assemble(folder, { key = KEY, clock = {}, hooks = {}, sent = [] } = {}) {
  const config = { dataDir: folder, databasePath: join(folder, 'course.db'), filesDir: join(folder, 'files') };
  const env = { NOTIFY_WEBHOOK_URL: 'https://hooks.example/x', ...(key ? { BACKUP_KEY: key } : {}) };
  const now = () => clock.now ?? Date.now();
  const db = openReloadable(config.databasePath);
  seedContent(db);
  const settings = createSettings(db);
  const audit = createAudit(db);
  const jobs = createJobs(db, { log: () => {} });
  const maintenance = { active: false };
  const send = async (url, options) => { sent.push({ url, body: JSON.parse(options.body) }); return { ok: true }; };
  const backups = createBackups({ db, config, settings, audit, jobs, maintenance, env, now, hooks, send, log: () => {} });
  return { folder, config, env, clock, hooks, sent, db, settings, audit, jobs, maintenance, backups };
}

export function world(options = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'curso-copias-'));
  const w = assemble(folder, options);
  const service = createService(w.db, { settings: w.settings });
  w.addUser = (email, role = 'student') => {
    const { user } = service.register({ name: 'Ana Pérez', email, password: 'clave-segura-1' });
    w.db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, user.id);
    return { id: user.id, email, role };
  };
  w.boss = w.addUser('jefa@example.com', 'superadmin');
  const ana = w.addUser('ana@example.com');
  w.admin = { id: 999, email: 'admin@example.com', role: 'admin' };
  w.db.prepare('INSERT INTO completions VALUES (?, ?, ?)').run(ana.id, 'fase-1/leccion-1', 5);
  w.db.prepare("INSERT INTO attempts VALUES ('a1', ?, 'exam', '1', '[]', 1, 2, 90, 1)").run(ana.id);
  w.db.prepare("INSERT INTO certificates (code, user_id, name, issued_at) VALUES ('CS-AAAA', ?, 'Ana', 9)").run(ana.id);
  w.settings.set('site.name', 'Mi academia');
  mkdirSync(join(w.config.filesDir, 'lecciones'), { recursive: true });
  writeFileSync(join(w.config.filesDir, 'logo.png'), 'PNG-logo');
  writeFileSync(join(w.config.filesDir, 'lecciones', 'foto.png'), Buffer.alloc(300_000, 7));
  // Como un reinicio del servidor: los mismos archivos, objetos nuevos.
  const opened = [w];
  w.restart = () => {
    const next = assemble(folder, options);
    opened.push(next);
    return next;
  };
  w.close = () => {
    for (const each of opened) {
      try { each.db.close(); } catch { /* ya cerrada */ }
    }
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  };
  return w;
}

/** Todo lo que una restauración debe devolver: datos y archivos. */
export function snapshot(w) {
  const rows = (table, order) => w.db.prepare(`SELECT * FROM ${table} ORDER BY ${order}`).all().map((r) => ({ ...r }));
  const files = {};
  const walk = (dir, prefix) => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path, `${prefix}${name}/`);
      else files[prefix + name] = readFileSync(path).toString('base64');
    }
  };
  walk(w.config.filesDir, '');
  return {
    users: rows('users', 'id'), completions: rows('completions', 'user_id'), attempts: rows('attempts', 'id'),
    certificates: rows('certificates', 'code'), lessons: rows('lessons', 'id'), questions: rows('questions', 'id'),
    modules: rows('modules', 'id'), courses: rows('courses', 'id'), name: w.settings.get('site.name'), files,
  };
}

/** Una copia real hecha por la versión anterior (esquema 3, sin las tablas de copias), como bytes. */
export async function olderBackupBytes(folder, secret) {
  const { DatabaseSync } = await import('node:sqlite');
  const { migrate } = await import('../../src/server/db.js');
  const { backupWorker } = await import('../../src/server/backup-worker.js');
  const old = join(folder, 'viejo');
  mkdirSync(join(old, 'files'), { recursive: true });
  const db = new DatabaseSync(join(old, 'course.db'));
  db.exec('PRAGMA foreign_keys = ON');
  migrate(db, 3);
  db.prepare("INSERT INTO users (email, name, password, created_at) VALUES ('vieja@example.com', 'Vieja', 'x:y', 1)").run();
  db.prepare("INSERT INTO settings VALUES ('site.name', '\"Academia vieja\"')").run();
  db.close();
  writeFileSync(join(old, 'files', 'viejo.txt'), 'de antes');
  const target = join(old, 'copia.apcs');
  const jobs = createJobs(openReloadable(':memory:'), { log: () => {} });
  await jobs.inWorker(backupWorker, {
    op: 'pack', staging: join(old, 'stage'), target, databasePath: join(old, 'course.db'), filesDir: join(old, 'files'),
    maxSchema: 3, appVersion: '0.0.0', createdAt: Date.now(), secret,
  });
  const bytes = readFileSync(target);
  rmSync(old, { recursive: true, force: true });
  return bytes;
}
