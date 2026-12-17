// Certificados emitidos, vistos desde el panel. Emitirlos es cosa de service.js.
// Revocar no borra: se anota revoked_at, deja de verificarse y no se vuelve a emitir.
import { transaction } from './db.js';
import { fail } from './errors.js';

const clean = (code) => String(code).trim().toUpperCase();

export function createCertificates(db, { now = Date.now } = {}) {
  const SELECT = 'SELECT c.*, u.email, u.name AS account_name FROM certificates c JOIN users u ON u.id = c.user_id';
  const get = (code) => db.prepare(`${SELECT} WHERE c.code = ?`).get(clean(code)) ?? null;

  function change(code, revoke) {
    return transaction(db, () => {
      const row = get(code) ?? fail(404, 'Ese certificado no existe.');
      if (Boolean(row.revoked_at) === revoke) fail(409, revoke ? 'Ese certificado ya está revocado.' : 'Ese certificado no está revocado.');
      db.prepare('UPDATE certificates SET revoked_at = ? WHERE code = ?').run(revoke ? now() : null, row.code);
      return get(row.code);
    });
  }

  return {
    get,
    list: () => db.prepare(`${SELECT} ORDER BY c.issued_at DESC, c.code`).all(),
    revoke: (code) => change(code, true),
    restore: (code) => change(code, false),
    isRevoked: (code) => Boolean(get(code)?.revoked_at),
    /** Ids de los cursos cuyo certificado se le revocó a esta persona. */
    revokedCourses: (userId) => new Set(db.prepare('SELECT course_id FROM certificates WHERE user_id = ? AND revoked_at IS NOT NULL')
      .all(userId).map((row) => row.course_id)),
  };
}
