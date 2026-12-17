// Registro de auditoría. Solo se añaden filas; cada una sella la anterior con SHA-256,
// así que alterar o quitar una de en medio se nota al verificar.
import { transaction } from './db.js';
import { sha256 } from './passwords.js';

const seal = (r) => sha256(JSON.stringify([r.id, r.at, r.actor_id, r.actor_email, r.action, r.target, r.result, r.ip, r.detail, r.prev_hash]));
const identity = (r) => JSON.stringify([r.at, r.actor_email, r.action, r.target, r.result, r.ip, r.detail]);

export function createAudit(db, { now = Date.now } = {}) {
  function append(entry) {
    return transaction(db, () => {
      const last = db.prepare('SELECT id, hash FROM audit ORDER BY id DESC LIMIT 1').get();
      const row = { ...entry, id: (last?.id ?? 0) + 1, prev_hash: last?.hash ?? '' };
      db.prepare('INSERT INTO audit (id, at, actor_id, actor_email, action, target, result, ip, detail, prev_hash, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(row.id, row.at, row.actor_id, row.actor_email, row.action, row.target, row.result, row.ip, row.detail, row.prev_hash, seal(row));
      return row.id;
    });
  }

  const all = () => db.prepare('SELECT * FROM audit ORDER BY id').all();

  return {
    /** actor: { id, email }. target: "user:3", "course:1"... detail nunca lleva contraseñas ni fichas. */
    record({ actor, action, target = '', result = 'ok', ip = '', detail = {} }) {
      return append({
        at: now(), actor_id: actor?.id ?? null, actor_email: actor?.email ?? '',
        action, target: String(target), result, ip: ip ?? '', detail: JSON.stringify(detail),
      });
    },

    list({ q = '', action = '', result = '', actorId, target = '', from, to, sort = 'at', dir = 'desc', limit = 50, offset = 0 } = {}) {
      const where = [];
      const args = [];
      const add = (sql, ...values) => { where.push(sql); args.push(...values); };
      if (q) {
        const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
        add("(actor_email LIKE ? ESCAPE '\\' OR action LIKE ? ESCAPE '\\' OR target LIKE ? ESCAPE '\\' OR ip LIKE ? ESCAPE '\\')", like, like, like, like);
      }
      if (action) add('action = ?', action);
      if (result) add('result = ?', result);
      if (actorId !== undefined) add('actor_id = ?', actorId);
      if (target) add('target = ?', target);
      if (from !== undefined) add('at >= ?', from);
      if (to !== undefined) add('at <= ?', to);
      const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const column = { at: 'id', actor: 'actor_email', action: 'action', result: 'result' }[sort] ?? 'id';
      const order = dir === 'asc' ? 'ASC' : 'DESC';
      return {
        total: db.prepare(`SELECT COUNT(*) AS n FROM audit ${filter}`).get(...args).n,
        rows: db.prepare(`SELECT * FROM audit ${filter} ORDER BY ${column} ${order}, id ${order} LIMIT ? OFFSET ?`)
          .all(...args, limit, offset)
          .map((r) => ({ ...r, detail: JSON.parse(r.detail) })),
      };
    },

    actions: () => db.prepare('SELECT DISTINCT action FROM audit ORDER BY action').all().map((r) => r.action),

    all,

    verify() {
      const rows = all();
      let previous = '';
      for (const [i, row] of rows.entries()) {
        if (row.id !== i + 1 || row.prev_hash !== previous || row.hash !== seal(row)) return { ok: false, entries: rows.length, brokenAt: row.id };
        previous = row.hash;
      }
      return { ok: true, entries: rows.length };
    },

    /** Para la restauración: añade las entradas de otro registro (all()) que aquí faltan. */
    merge(entries) {
      transaction(db, () => {
        const here = new Map();
        for (const row of all()) here.set(identity(row), (here.get(identity(row)) ?? 0) + 1);
        for (const row of entries) {
          const key = identity(row);
          if (here.get(key)) here.set(key, here.get(key) - 1);
          else {
            const { at, actor_id, actor_email, action, target, result, ip, detail } = row;
            append({ at, actor_id, actor_email, action, target, result, ip, detail });
          }
        }
      });
    },
  };
}
