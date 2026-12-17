// Tareas en segundo plano: una detrás de otra, dentro del mismo proceso, con su avance en la base.
import { Worker } from 'node:worker_threads';
import { fail } from './errors.js';

const view = (row) => (row ? {
  id: row.id, type: row.type, status: row.status, progress: row.progress, message: row.message,
  result: row.result ? JSON.parse(row.result) : null, createdBy: row.created_by,
  createdAt: row.created_at, startedAt: row.started_at, finishedAt: row.finished_at,
} : null);

export function createJobs(db, { now = Date.now, log = console.error } = {}) {
  const handlers = new Map();
  const tasks = new Map();
  let tail = Promise.resolve();
  let timer;

  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const row = (id) => db.prepare('SELECT * FROM jobs WHERE id = ?').get(Number(id) || 0);

  async function execute(id) {
    const job = row(id);
    if (!job || job.status !== 'queued') return;
    run("UPDATE jobs SET status = 'running', started_at = ? WHERE id = ?", now(), id);
    const progress = (percent, message = '') =>
      run('UPDATE jobs SET progress = ?, message = ? WHERE id = ?', Math.max(0, Math.min(100, Math.round(percent))), message, id);
    try {
      const result = await handlers.get(job.type)({ id, payload: JSON.parse(job.payload ?? 'null'), createdBy: job.created_by, progress });
      run("UPDATE jobs SET status = 'done', progress = 100, result = ?, finished_at = ? WHERE id = ?",
        JSON.stringify(result ?? null), now(), id);
    } catch (error) {
      log(error);
      run("UPDATE jobs SET status = 'failed', message = ?, finished_at = ? WHERE id = ?", String(error?.message ?? error), now(), id);
    }
  }

  // setImmediate: la petición que la encola responde antes de que empiece.
  const queue = (id) => {
    tail = tail.then(() => new Promise((ok) => setImmediate(ok))).then(() => execute(id)).catch(log);
  };

  async function tick() {
    for (const [name, task] of tasks) {
      try {
        await task(now());
      } catch (error) {
        log(`Tarea programada "${name}":`, error);
      }
    }
  }

  return {
    register(type, handler) { handlers.set(type, handler); },

    enqueue(type, payload = null, createdBy = null) {
      if (!handlers.has(type)) fail(400, 'Ese tipo de tarea no existe.');
      const { lastInsertRowid } = run("INSERT INTO jobs (type, status, payload, created_by, created_at) VALUES (?, 'queued', ?, ?, ?)",
        type, JSON.stringify(payload), createdBy, now());
      const id = Number(lastInsertRowid);
      queue(id);
      return id;
    },

    get: (id) => view(row(id)),

    list({ type, limit = 20 } = {}) {
      return db.prepare('SELECT * FROM jobs WHERE (?1 IS NULL OR type = ?1) ORDER BY id DESC LIMIT ?2').all(type ?? null, limit).map(view);
    },

    /** Se resuelve cuando no queda nada en la cola. */
    idle: () => tail,

    /** Al arrancar: lo que quedó a medias ha fallado; lo que no llegó a empezar se ejecuta. */
    recover() {
      run("UPDATE jobs SET status = 'failed', message = 'El servidor se detuvo a mitad de la tarea.', finished_at = ? WHERE status = 'running'", now());
      for (const job of db.prepare("SELECT id, type FROM jobs WHERE status = 'queued' ORDER BY id").all()) {
        if (handlers.has(job.type)) queue(job.id);
        else run("UPDATE jobs SET status = 'failed', message = 'Tipo de tarea desconocido.', finished_at = ? WHERE id = ?", now(), job.id);
      }
    },

    /** task(now) se llama cada minuto y decide si le toca. */
    schedule(name, task) { tasks.set(name, task); },
    tick,
    start(every = 60_000) {
      timer ??= setInterval(tick, every);
      timer.unref();
    },
    stop() {
      clearInterval(timer);
      timer = undefined;
    },

    /**
     * Para trabajo pesado: ejecuta fn(data, progress) en otro hilo. fn se envía como texto,
     * así que no puede usar nada de fuera: que importe lo que necesite con await import('node:...').
     */
    inWorker(fn, data, onProgress = () => {}) {
      const source = `
        const { parentPort, workerData } = require('node:worker_threads');
        (${fn.toString()})(workerData, (percent, message) => parentPort.postMessage({ progress: [percent, message] }))
          .then((result) => parentPort.postMessage({ result }), (error) => parentPort.postMessage({ error: String(error?.message ?? error) }));`;
      return new Promise((resolve, reject) => {
        const worker = new Worker(source, { eval: true, workerData: data });
        worker.on('message', (message) => {
          if (message.progress) onProgress(...message.progress);
          else if (message.error !== undefined) reject(new Error(message.error));
          else resolve(message.result);
        });
        worker.on('error', reject);
        worker.on('exit', (code) => reject(new Error(`El hilo terminó sin resultado (${code}).`)));
      });
    },
  };
}
