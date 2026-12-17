// Cambios de rol, estado y borrado de cuentas, con las reglas que no se pueden saltar.
// actor es la sesión que actúa: { id, role }.
import { transaction } from './db.js';
import { fail } from './errors.js';
import { can, ROLES, STATUSES } from './permissions.js';

export function createUsers(db) {
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);

  const get = (id) => one('SELECT id, email, name, role, status, created_at, last_login_at FROM users WHERE id = ?', Number(id) || 0);

  const endSessions = (id) => { run('DELETE FROM sessions WHERE user_id = ?', id); };

  /** La cuenta, si actor puede tocarla. Un administrador no toca cuentas de administración ajenas. */
  function assertCanManage(actor, id) {
    const target = get(id) ?? fail(404, 'Esa cuenta no existe.');
    if (actor.role !== 'superadmin' && target.role !== 'student' && target.id !== actor.id) {
      fail(403, 'Solo un superadministrador puede tocar esa cuenta.');
    }
    return target;
  }

  const require = (actor, permission) => {
    if (!can(actor, permission)) fail(403, 'No tienes permiso para hacer eso.');
  };

  function keepOneSuperadmin(target) {
    if (target.role !== 'superadmin') return;
    const others = one("SELECT COUNT(*) AS n FROM users WHERE role = 'superadmin' AND status = 'active' AND id <> ?", target.id).n;
    if (!others) fail(409, 'Debe quedar al menos un superadministrador activo.');
  }

  return {
    get,
    endSessions,
    assertCanManage,

    setStatus(actor, id, status) {
      require(actor, 'users.status');
      if (!STATUSES.includes(status)) fail(400, 'Ese estado no existe.');
      return transaction(db, () => {
        const target = assertCanManage(actor, id);
        if (status !== 'active') {
          if (target.id === actor.id) fail(409, 'No puedes desactivar tu propia cuenta.');
          keepOneSuperadmin(target);
          endSessions(target.id);
        }
        run('UPDATE users SET status = ? WHERE id = ?', status, target.id);
        return { ...target, status };
      });
    },

    setRole(actor, id, role) {
      require(actor, 'users.roles');
      if (!ROLES.includes(role)) fail(400, 'Ese rol no existe.');
      return transaction(db, () => {
        const target = assertCanManage(actor, id);
        if (target.id === actor.id) fail(409, 'No puedes cambiar tu propio rol.');
        if (role !== 'superadmin') keepOneSuperadmin(target);
        run('UPDATE users SET role = ? WHERE id = ?', role, target.id);
        return { ...target, role };
      });
    },

    remove(actor, id) {
      require(actor, 'users.delete');
      return transaction(db, () => {
        const target = assertCanManage(actor, id);
        if (target.id === actor.id) fail(409, 'No puedes borrar tu propia cuenta.');
        keepOneSuperadmin(target);
        run('DELETE FROM users WHERE id = ?', target.id);
        return target;
      });
    },
  };
}
