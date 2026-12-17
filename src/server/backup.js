// Copias de seguridad: historial, creación, importación, restauración, programación y avisos.
// El cifrado y la lectura del archivo viven en backup-worker.js y corren en otro hilo.
import { randomBytes, createHash } from 'node:crypto';
import {
  closeSync, copyFileSync, cpSync, createReadStream, createWriteStream, existsSync, mkdirSync, mkdtempSync, openSync,
  readFileSync, readSync, renameSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { backupWorker } from './backup-worker.js';
import { createAudit } from './audit.js';
import { keepIdentifiers, openDatabase, readIdentifiers, SCHEMA_VERSION, transaction } from './db.js';
import { upgradeContent } from './content.js';
import { fail } from './errors.js';
import { can } from './permissions.js';
import pkg from '../../package.json' with { type: 'json' };

export const ORIGINS = { manual: 'Manual', scheduled: 'Programada', safety: 'Previa a restaurar', imported: 'Importada' };
export const FREQUENCIES = { off: 'Desactivadas', daily: 'Cada día', weekly: 'Cada semana', monthly: 'Cada mes' };
export const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const POLICIES = {
  scheduled: 'Borrar solo las programadas más antiguas',
  all: 'Borrar las más antiguas de cualquier tipo',
  none: 'No borrar ninguna',
};

const EXTENSION = '.apcs';
const MAX_UPLOAD = 1024 ** 3;

// Lo que describe a esta instalación y no puede volver atrás al restaurar.
const CARRIED = ['jobs', 'notifications', 'backups', 'restores', 'backup_state'];

const SCHEDULE = {
  frequency: ['backups.schedule.frequency', { type: 'string', default: 'off', values: Object.keys(FREQUENCIES) }],
  time: ['backups.schedule.time', { type: 'string', default: '03:00', min: 5, max: 5 }],
  weekday: ['backups.schedule.weekday', { type: 'integer', default: 1, min: 0, max: 6 }],
  day: ['backups.schedule.day', { type: 'integer', default: 1, min: 1, max: 28 }],
  retentionCount: ['backups.retention.count', { type: 'integer', default: 7, min: 1, max: 365 }],
  retentionPolicy: ['backups.retention.policy', { type: 'string', default: 'scheduled', values: Object.keys(POLICIES) }],
  notifySuccess: ['backups.notify.success', { type: 'boolean', default: true }],
  notifyFailure: ['backups.notify.failure', { type: 'boolean', default: true }],
  // Decide en qué carpeta del servidor se escribe: solo superadministración.
  directory: ['backups.directory', { type: 'string', default: '', max: 300, permission: 'settings.security' }],
};

const inside = (parent, child) => {
  const path = relative(resolve(parent), resolve(child));
  return path === '' || (!path.startsWith('..') && !isAbsolute(path));
};
const remove = (path) => rmSync(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

/** En Windows renombrar puede fallar un instante si algo (antivirus, índice) tiene el archivo abierto. */
function move(from, to) {
  for (let attempt = 0; ; attempt++) {
    try {
      return renameSync(from, to);
    } catch (error) {
      if (attempt >= 10 || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  }
}

/** El instante programado más reciente (hora local del servidor) que ya ha llegado. */
export function lastSlot(now, { frequency, time, weekday, day }) {
  const [hours, minutes] = /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time.split(':').map(Number) : [3, 0];
  const slot = new Date(now);
  slot.setHours(hours, minutes, 0, 0);
  if (frequency === 'monthly') {
    slot.setDate(day);
    if (slot.getTime() > now) slot.setMonth(slot.getMonth() - 1);
  } else if (frequency === 'weekly') {
    slot.setDate(slot.getDate() - ((slot.getDay() - weekday + 7) % 7));
    if (slot.getTime() > now) slot.setDate(slot.getDate() - 7);
  } else if (slot.getTime() > now) slot.setDate(slot.getDate() - 1);
  return slot.getTime();
}

export function createBackups({
  db, config, settings, audit, jobs, maintenance,
  env = process.env, now = Date.now, hooks = {}, send = fetch, log = console.error,
}) {
  for (const [key, definition] of Object.values(SCHEDULE)) {
    settings.define(key, { permission: 'backups.schedule', ...definition });
  }
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const temporary = join(config.dataDir, 'backup-tmp');
  const journal = join(config.dataDir, 'restore.journal');
  const keyFile = join(config.dataDir, 'backup.key');
  const liveDb = resolve(config.databasePath);
  const liveFiles = resolve(config.filesDir);
  const paths = {
    newDb: `${liveDb}.restore-new`, oldDb: `${liveDb}.restore-old`,
    newFiles: `${liveFiles}.restore-new`, oldFiles: `${liveFiles}.restore-old`,
  };

  const configuration = () => Object.fromEntries(Object.entries(SCHEDULE).map(([name, [key]]) => [name, settings.get(key)]));

  // Lo que el servidor usa para trabajar: ni se puede elegir como destino ni estar dentro de él.
  const reserved = () => [temporary, journal, keyFile, liveDb, ...Object.values(paths)];

  function directory(configured = settings.get(SCHEDULE.directory[0])) {
    if (!configured) return resolve(config.dataDir, 'backups');
    if (!isAbsolute(configured)) fail(400, 'La carpeta de copias debe ser una ruta absoluta (por ejemplo D:\\Copias o /var/copias).');
    const path = resolve(configured);
    // Dentro de "files" las copias se copiarían a sí mismas y podrían acabar publicadas.
    if (inside(liveFiles, path)) fail(400, 'La carpeta de copias no puede estar dentro de la carpeta de archivos subidos.');
    // La carpeta de datos, la raíz del disco o cualquier carpeta que las contenga: restaurar las reemplazaría.
    if (inside(path, resolve(config.dataDir)) || inside(path, liveFiles)) {
      fail(400, 'La carpeta de copias no puede ser la carpeta de datos, la raíz del disco ni una carpeta que las contenga: usa una carpeta propia.');
    }
    if (reserved().some((own) => inside(own, path) || inside(path, own))) {
      fail(400, 'Esa carpeta la usa el servidor para trabajar (temporales, base de datos o clave) y se vacía al reiniciar: elige otra.');
    }
    return path;
  }

  function writableDirectory(configured) {
    const path = directory(configured);
    if (existsSync(path) && !statSync(path).isDirectory()) fail(400, 'Esa ruta es un archivo, no una carpeta.');
    try {
      mkdirSync(path, { recursive: true });
      const probe = join(path, `.prueba-${randomBytes(4).toString('hex')}`);
      writeFileSync(probe, '');
      remove(probe);
    } catch {
      fail(400, 'No se puede crear ni escribir en esa carpeta del servidor: revisa que la unidad exista y los permisos.');
    }
    return path;
  }

  // ---- Clave ----
  const keyInfo = () => (env.BACKUP_KEY ? { source: 'env' } : { source: 'file', file: keyFile });

  function secret() {
    if (env.BACKUP_KEY) {
      if (env.BACKUP_KEY.length < 16) fail(500, 'BACKUP_KEY es demasiado corta: usa al menos 16 caracteres.');
      return env.BACKUP_KEY;
    }
    if (!existsSync(keyFile)) {
      mkdirSync(config.dataDir, { recursive: true });
      writeFileSync(keyFile, `${randomBytes(32).toString('hex')}\n`, { flag: 'wx', mode: 0o600 });
      log(`Se creó la clave de las copias en ${keyFile}. Guarda otra fuera de este equipo: sin ella no se pueden restaurar.`);
    }
    return readFileSync(keyFile, 'utf8').trim();
  }

  // ---- Historial ----
  function view(row) {
    if (!row) return null;
    let { status, message } = row;
    const path = join(row.directory, row.file);
    if (status === 'ok') {
      const size = existsSync(path) ? statSync(path).size : null;
      if (size !== row.size) {
        status = 'incomplete';
        message = size === null ? 'El archivo ya no está en el servidor.' : 'El tamaño del archivo cambió: está incompleto o alterado.';
      }
    }
    return {
      id: row.id, file: row.file, directory: row.directory, origin: row.origin, status, message,
      size: row.size, sha256: row.sha256, createdAt: row.created_at, durationMs: row.duration_ms,
      actorEmail: row.actor_email, validation: row.validation ? JSON.parse(row.validation) : null,
    };
  }
  const row = (id) => one('SELECT * FROM backups WHERE id = ?', Number(id) || 0);
  const get = (id) => view(row(id));
  const found = (id) => get(id) ?? fail(404, 'Esa copia no existe.');
  const filePath = (id) => {
    const item = found(id);
    return join(item.directory, basename(item.file));
  };

  function insert(origin, actor, status = 'queued') {
    const stamp = new Date(now()).toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
    const file = `copia-${stamp}-${randomBytes(3).toString('hex')}${EXTENSION}`;
    let folder;
    try {
      folder = directory();
    } catch {
      folder = settings.get(SCHEDULE.directory[0]); // se anota igual; la tarea falla y lo explica
    }
    return Number(run(
      'INSERT INTO backups (file, directory, origin, status, created_at, created_by, actor_email) VALUES (?, ?, ?, ?, ?, ?, ?)',
      file, folder, origin, status, now(), actor?.id ?? null, actor?.email ?? '',
    ).lastInsertRowid);
  }

  const record = (actor, action, target, result = 'ok', detail = {}, ip = '') =>
    audit.record({ actor, action, target, result, detail, ip });

  // ---- Avisos ----
  async function notify(level, title, body) {
    if (!settings.get(SCHEDULE[level === 'error' ? 'notifyFailure' : 'notifySuccess'][0])) return;
    run('INSERT INTO notifications (at, level, title, body) VALUES (?, ?, ?, ?)', now(), level, title, body);
    if (!env.NOTIFY_WEBHOOK_URL) return;
    try {
      const response = await send(env.NOTIFY_WEBHOOK_URL, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ level, title, body, at: new Date(now()).toISOString() }),
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) log(`El webhook de avisos respondió ${response.status}.`);
    } catch (error) {
      log('No se pudo enviar el aviso al webhook:', error.message);
    }
  }

  const notifications = (limit = 10) => all(
    'SELECT id, at, level, title, body, read_at AS readAt FROM notifications ORDER BY id DESC LIMIT ?', limit)
    .map((n) => ({ ...n }));
  const markRead = () => { run('UPDATE notifications SET read_at = ? WHERE read_at IS NULL', now()); };

  // ---- Trabajo en otro hilo ----
  async function workspace(work) {
    mkdirSync(temporary, { recursive: true });
    const folder = mkdtempSync(join(temporary, 'tarea-'));
    try {
      return await work(folder);
    } finally {
      remove(folder);
    }
  }

  const inWorker = (data, progress, from, to) =>
    jobs.inWorker(backupWorker, { ...data, secret: secret() }, (percent, message) => progress(from + ((to - from) * percent) / 100, message));

  /** Descifra la copia en out y la valida entera. */
  const unpack = (source, out, progress, from = 0, to = 100) => {
    if (!existsSync(source)) fail(404, 'El archivo de esa copia ya no está en el servidor.');
    return inWorker({ op: 'unpack', source, out, maxSchema: SCHEMA_VERSION }, progress, from, to);
  };

  /** Crea el archivo de la fila id y lo vuelve a leer para comprobarlo. */
  async function write(id, progress, from = 0, to = 100) {
    const started = now();
    run("UPDATE backups SET status = 'running' WHERE id = ?", id);
    let target;
    try {
      const item = row(id);
      target = join(writableDirectory(), item.file);
      run('UPDATE backups SET directory = ? WHERE id = ?', dirname(target), id);
      const middle = from + (to - from) * 0.65;
      const result = await workspace(async (folder) => {
        const written = await inWorker({
          op: 'pack', staging: join(folder, 'pack'), target, databasePath: liveDb, filesDir: liveFiles,
          maxSchema: SCHEMA_VERSION, appVersion: pkg.version ?? '0.0.0', createdAt: started,
        }, progress, from, middle);
        const validation = await unpack(target, join(folder, 'check'), progress, middle, to);
        return { ...written, validation };
      });
      run("UPDATE backups SET status = 'ok', size = ?, sha256 = ?, duration_ms = ?, validation = ?, message = '' WHERE id = ?",
        result.size, result.sha256, now() - started, JSON.stringify(result.validation), id);
    } catch (error) {
      if (target) {
        remove(target);
        remove(`${target}.part`);
      }
      run("UPDATE backups SET status = 'failed', duration_ms = ?, message = ? WHERE id = ?", now() - started, String(error.message), id);
      throw error;
    }
  }

  // ---- Retención ----
  function retain() {
    const { retentionPolicy, retentionCount } = configuration();
    if (retentionPolicy === 'none') return;
    const filter = retentionPolicy === 'scheduled' ? "AND origin = 'scheduled'" : '';
    const old = all(`SELECT * FROM backups WHERE status = 'ok' ${filter} ORDER BY id DESC LIMIT -1 OFFSET ?`, retentionCount);
    for (const item of old) {
      remove(join(item.directory, item.file));
      run('DELETE FROM backups WHERE id = ?', item.id);
      record(null, 'backup.retention', `backup:${item.id}`, 'ok', { file: item.file, policy: retentionPolicy });
    }
  }

  jobs.register('backup.create', async ({ payload, progress }) => {
    const { id, actor, ip } = payload;
    const item = row(id) ?? fail(404, 'Esa copia se borró antes de empezar.');
    try {
      await write(id, progress);
    } catch (error) {
      record(actor, 'backup.create', `backup:${id}`, 'error', { file: item.file, error: String(error.message) }, ip);
      await notify('error', 'Falló una copia de seguridad', `${item.file}: ${error.message}`);
      throw error;
    }
    record(actor, 'backup.create', `backup:${id}`, 'ok', { file: item.file, origin: item.origin }, ip);
    retain();
    await notify('success', 'Copia de seguridad creada', `${item.file} (${ORIGINS[item.origin].toLowerCase()}).`);
    return { id };
  });

  function create({ actor = null, origin = 'manual', ip = '' } = {}) {
    const id = insert(origin, actor);
    return { id, jobId: jobs.enqueue('backup.create', { id, actor: actor && { id: actor.id, email: actor.email }, ip }, actor?.id ?? null) };
  }

  // ---- Comprobar e importar ----
  jobs.register('backup.verify', async ({ payload, progress }) => {
    const { id, actor, ip, imported } = payload;
    const item = found(id);
    try {
      const validation = await workspace((folder) => unpack(join(item.directory, item.file), folder, progress));
      run("UPDATE backups SET status = 'ok', validation = ?, message = '' WHERE id = ?", JSON.stringify(validation), id);
      record(actor, imported ? 'backup.import' : 'backup.verify', `backup:${id}`, 'ok', { file: item.file }, ip);
      return { id };
    } catch (error) {
      // Con otra clave no se sabe si el archivo está bien: una copia buena no pasa a "fallida" por eso.
      const wrongKey = /clave actual/.test(String(error.message));
      if (!(wrongKey && row(id)?.status === 'ok')) {
        run("UPDATE backups SET status = 'failed', validation = NULL, message = ? WHERE id = ?", String(error.message), id);
      }
      record(actor, imported ? 'backup.import' : 'backup.verify', `backup:${id}`, 'error', { file: item.file, error: String(error.message) }, ip);
      throw error;
    }
  });

  function verify(id, actor, ip = '') {
    const item = found(id);
    if (item.status === 'queued' || item.status === 'running') fail(409, 'Esa copia todavía se está creando.');
    return jobs.enqueue('backup.verify', { id: item.id, actor: { id: actor.id, email: actor.email }, ip }, actor.id);
  }

  async function importStream(stream, actor, { ip = '', maxBytes = MAX_UPLOAD } = {}) {
    const folder = writableDirectory();
    mkdirSync(temporary, { recursive: true });
    const upload = join(temporary, `subida-${randomBytes(8).toString('hex')}`);
    const hash = createHash('sha256');
    let size = 0;
    try {
      await pipeline(stream instanceof ReadableStream ? Readable.fromWeb(stream) : stream, new Transform({
        transform(chunk, _, done) {
          size += chunk.length;
          if (size > maxBytes) return done(Object.assign(new Error('grande'), { tooBig: true }));
          hash.update(chunk);
          done(null, chunk);
        },
      }), createWriteStream(upload, { mode: 0o600 }));
      const magic = Buffer.alloc(8);
      const file = openSync(upload, 'r');
      try {
        readSync(file, magic, 0, 8, 0);
      } finally {
        closeSync(file);
      }
      if (magic.toString('latin1') !== 'APCSBK01') fail(400, 'Ese archivo no es una copia de seguridad de esta plataforma.');
      const sha256 = hash.digest('hex');
      const same = all("SELECT * FROM backups WHERE sha256 = ? AND status = 'ok'", sha256).map(view).find((b) => b.status === 'ok');
      if (same) fail(409, `Esa copia ya está en el historial (${same.file}).`);
      const id = insert('imported', actor, 'running');
      const target = join(folder, row(id).file);
      copyFileSync(upload, target);
      run('UPDATE backups SET size = ?, sha256 = ? WHERE id = ?', size, sha256, id);
      const jobId = jobs.enqueue('backup.verify', { id, actor: { id: actor.id, email: actor.email }, ip, imported: true }, actor.id);
      return { id, jobId };
    } catch (error) {
      if (error.tooBig) fail(413, 'El archivo es demasiado grande.');
      throw error;
    } finally {
      remove(upload);
    }
  }

  function deleteBackup(id, actor, ip = '') {
    const item = found(id);
    if (item.status === 'queued' || item.status === 'running') fail(409, 'Esa copia todavía se está creando.');
    remove(join(item.directory, item.file));
    run('DELETE FROM backups WHERE id = ?', item.id);
    record(actor, 'backup.delete', `backup:${item.id}`, 'ok', { file: item.file }, ip);
  }

  // ---- Restaurar ----
  /**
   * Deshace un intercambio a medias usando el diario. Sirve igual tras un error que tras un corte
   * del proceso: lo que haya en ".restore-old" es lo que había antes.
   */
  function rollback() {
    const state = JSON.parse(readFileSync(journal, 'utf8'));
    try { db.close(); } catch { /* ya cerrada */ }
    let last = null;
    // Cada paso comprueba lo que queda por hacer, así que repetirlo es seguro. Un bloqueo pasajero
    // del sistema de archivos no puede dejar el sitio sin base de datos.
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        hooks.step?.('rollback');
        if (existsSync(paths.oldDb)) {
          remove(`${liveDb}-journal`);
          move(paths.oldDb, liveDb);
        }
        if (existsSync(paths.oldFiles)) {
          remove(liveFiles);
          move(paths.oldFiles, liveFiles);
        } else if (!state.hadFiles) remove(liveFiles);
        remove(journal);
        last = null;
        break;
      } catch (error) {
        last = error;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
      }
    }
    // Pase lo que pase, la base vuelve a abrirse: sin ella el sitio entero falla.
    try { db.reopen(); } catch (error) { last ??= error; }
    if (last) throw last;
  }

  const cleanStaging = () => Object.values(paths).forEach(remove);

  /**
   * Prepara la base definitiva (migrada, con la auditoría, el historial y los contadores actuales)
   * y la intercambia. Es todo síncrono: nada puede escribir entre la lectura y el cambio.
   */
  function swap(restoreRow) {
    const staged = openDatabase(paths.newDb);
    try {
      // Una copia de una versión anterior puede traer el contenido v1: se actualiza antes de restaurar.
      if (staged.prepare("SELECT 1 FROM settings WHERE key = 'content.seeded'").get()) upgradeContent(staged);
      const identifiers = readIdentifiers(db);
      const carried = CARRIED.map((table) => [table, all(`SELECT * FROM ${table}`)]);
      transaction(staged, () => {
        staged.exec('DELETE FROM sessions; DELETE FROM password_resets');
        createAudit(staged, { now }).merge(audit.all());
        for (const [table, rows] of carried) {
          staged.exec(`DELETE FROM ${table}`);
          for (const item of rows) {
            const columns = Object.keys(item);
            staged.prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`)
              .run(...columns.map((c) => item[c]));
          }
        }
        keepIdentifiers(staged, identifiers);
        const columns = Object.keys(restoreRow);
        staged.prepare(`INSERT INTO restores (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`)
          .run(...columns.map((c) => restoreRow[c]));
      });
    } finally {
      staged.close();
    }

    const hadFiles = existsSync(liveFiles);
    db.close();
    try {
      // La base actual se copia (no se mueve): en ningún instante falta el archivo.
      copyFileSync(liveDb, paths.oldDb);
      writeFileSync(`${journal}.part`, JSON.stringify({ hadFiles, at: now() }));
      move(`${journal}.part`, journal);
      move(paths.newDb, liveDb);
      hooks.step?.('database-swapped');
      if (hadFiles) move(liveFiles, paths.oldFiles);
      hooks.step?.('files-moved');
      move(paths.newFiles, liveFiles);
      hooks.step?.('files-swapped');
      hooks.step?.('reopening');
      db.reopen();
      one('SELECT COUNT(*) AS n FROM users');
      remove(journal); // a partir de aquí la restauración es definitiva
    } catch (error) {
      try {
        if (existsSync(journal)) rollback();
        else db.reopen();
      } catch (again) {
        log('No se pudo dejar la base de datos como estaba:', again);
      }
      throw error;
    }
  }

  jobs.register('backup.restore', async ({ payload, progress }) => {
    const { id, actor, ip } = payload;
    const item = found(id);
    const restoreRow = {
      at: now(), actor_id: actor.id, actor_email: actor.email, backup_file: item.file,
      backup_created_at: item.validation?.manifest.createdAt ?? item.createdAt, safety_file: '', result: 'ok', message: '',
    };
    try {
      await workspace(async (folder) => {
        const out = join(folder, 'restore');
        // Primero se valida todo, con el sitio funcionando.
        await unpack(join(item.directory, item.file), out, progress, 0, 40);
        cleanStaging();
        mkdirSync(dirname(liveFiles), { recursive: true });
        copyFileSync(join(out, 'database.db'), paths.newDb);
        cpSync(join(out, 'files'), paths.newFiles, { recursive: true });

        maintenance.active = true;
        progress(45, 'Copia de seguridad previa');
        const safety = insert('safety', actor);
        restoreRow.safety_file = row(safety).file;
        await write(safety, progress, 45, 85);
        hooks.step?.('safety-done');
        progress(90, 'Sustituyendo los datos');
        swap(restoreRow);
      });
    } catch (error) {
      // Anotar el fallo nunca debe tapar el error ni dejar la tarea "en curso" para siempre.
      try {
        run(`INSERT INTO restores (${Object.keys(restoreRow).join(', ')}) VALUES (${Object.keys(restoreRow).map(() => '?').join(', ')})`,
          ...Object.values({ ...restoreRow, result: 'error', message: String(error.message) }));
        record(actor, 'backup.restore', `backup:${id}`, 'error', { file: item.file, error: String(error.message) }, ip);
        await notify('error', 'Falló una restauración', `${item.file}: ${error.message} Los datos anteriores siguen igual.`);
      } catch (again) {
        log('No se pudo anotar el fallo de la restauración:', again);
      }
      throw error;
    } finally {
      maintenance.active = false;
      cleanStaging();
    }
    record(actor, 'backup.restore', `backup:${id}`, 'ok', { file: item.file, safety: restoreRow.safety_file }, ip);
    await notify('success', 'Plataforma restaurada', `Se restauró ${item.file}.`);
    return { id };
  });

  function restore(id, actor, ip = '') {
    const item = found(id);
    // Una copia dañada también se intenta: la comprobación completa explica por qué no sirve.
    if (item.status === 'queued' || item.status === 'running') fail(409, 'Esa copia todavía se está creando.');
    const busy = one("SELECT 1 FROM jobs WHERE type = 'backup.restore' AND status IN ('queued', 'running')");
    if (busy) fail(409, 'Ya hay una restauración en marcha.');
    return jobs.enqueue('backup.restore', { id: item.id, actor: { id: actor.id, email: actor.email }, ip }, actor.id);
  }

  const restores = (limit = 10) => all(
    `SELECT id, at, actor_email AS actorEmail, backup_file AS backupFile, backup_created_at AS backupCreatedAt,
      safety_file AS safetyFile, result, message FROM restores ORDER BY id DESC LIMIT ?`, limit).map((r) => ({ ...r }));

  // ---- Programación ----
  function saveSchedule(values, actor, ip = '') {
    const changes = Object.entries(SCHEDULE).filter(([name]) => values?.[name] !== undefined);
    for (const [name, [key, definition]] of changes) {
      // Sin cambios no hace falta permiso: el formulario envía todos sus campos.
      if (values[name] !== settings.get(key) && !can(actor, definition.permission ?? 'backups.schedule')) {
        fail(403, 'No tienes permiso para cambiar eso.');
      }
    }
    if (values.time !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(values.time)) fail(400, 'La hora va en formato 24 horas, por ejemplo 03:00.');
    if (values.directory) writableDirectory(String(values.directory).trim());
    transaction(db, () => {
      for (const [name, [key]] of changes) settings.set(key, values[name]);
    });
    record(actor, 'backup.schedule', 'settings', 'ok', Object.fromEntries(changes.map(([name]) => [name, values[name]])), ip);
    tick(now());
    return configuration();
  }

  /** Lo llama el planificador cada minuto. Cada instante programado se ejecuta una sola vez. */
  function tick(time = now()) {
    if (maintenance.active) return;
    const schedule = configuration();
    const signature = [schedule.frequency, schedule.time, schedule.weekday, schedule.day].join('|');
    let state = one('SELECT * FROM backup_state WHERE id = 1');
    if (state?.signature !== signature) {
      // Programación nueva o cambiada: cuentan los instantes a partir de ahora.
      run(`INSERT INTO backup_state (id, signature, armed_at, last_slot) VALUES (1, ?, ?, 0)
        ON CONFLICT (id) DO UPDATE SET signature = excluded.signature, armed_at = excluded.armed_at, last_slot = 0`, signature, time);
      state = { armed_at: time, last_slot: 0 };
    }
    if (schedule.frequency === 'off') return;
    const slot = lastSlot(time, schedule);
    if (slot <= state.armed_at || slot <= state.last_slot) return;
    run('UPDATE backup_state SET last_slot = ? WHERE id = 1', slot);
    create({ origin: 'scheduled' });
  }

  /** Cuándo toca la siguiente, para mostrarlo. */
  function nextRun(time = now()) {
    const schedule = configuration();
    if (schedule.frequency === 'off') return null;
    const step = { daily: 1, weekly: 7, monthly: 31 }[schedule.frequency];
    const later = new Date(time);
    later.setDate(later.getDate() + step);
    let slot = lastSlot(later.getTime(), schedule);
    // Con meses cortos el salto de 31 días puede pasarse uno.
    while (schedule.frequency === 'monthly') {
      const previous = lastSlot(slot - 1, schedule);
      if (previous <= time) break;
      slot = previous;
    }
    return slot;
  }

  /** Al arrancar: deshace un intercambio cortado y marca lo que quedó a medias. */
  function recover() {
    if (existsSync(journal)) {
      rollback();
      record(null, 'backup.restore', 'startup', 'error', { error: 'El servidor se detuvo a mitad de la restauración; se dejó todo como estaba.' });
      run('INSERT INTO notifications (at, level, title, body) VALUES (?, ?, ?, ?)', now(), 'error',
        'Restauración interrumpida', 'El servidor se detuvo a mitad. Se conservaron los datos anteriores.');
    }
    cleanStaging();
    remove(`${journal}.part`);
    remove(temporary);
    for (const item of all("SELECT * FROM backups WHERE status = 'running'")) {
      remove(join(item.directory, `${item.file}.part`));
      run("UPDATE backups SET status = 'incomplete', message = 'El servidor se detuvo antes de terminarla.' WHERE id = ?", item.id);
    }
  }

  return {
    create, verify, importStream, restore, restores, recover, tick, nextRun, saveSchedule, configuration,
    notifications, markRead, keyInfo, directory, filePath, get,
    liveCounts: () => ({ users: one('SELECT COUNT(*) AS n FROM users').n }),
    remove: deleteBackup,
    list: () => all('SELECT * FROM backups ORDER BY id DESC').map(view),
  };
}
