// Cuentas: cambios de rol, estado, datos y borrado (con las reglas que no se pueden saltar),
// enlaces para restablecer la contraseña y las consultas del panel.
// actor es la sesión que actúa: { id, role }.
import { randomBytes } from 'node:crypto';
import { transaction } from './db.js';
import { fail } from './errors.js';
import { sha256, hashPassword } from './passwords.js';
import { checkPassword } from './password-policy.js';
import { can, ROLES, STATUSES } from './permissions.js';
import { paginate } from '../lib/table.js';

export const RESET_MS = 3_600_000;
const DAY = 86_400_000;
const BAD_LINK = 'El enlace no es válido o ya caducó. Pide uno nuevo a quien administra el curso.';

const plain = (value) => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const day = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(value ?? '') ? Date.parse(`${value}T00:00:00Z`) : NaN);

/** Las mismas reglas que al registrarse. */
function cleanProfile({ name, email } = {}) {
  const text = (value) => (typeof value === 'string' ? value : '');
  const clean = { name: text(name).trim().replace(/\s+/g, ' '), email: text(email).trim().toLowerCase() };
  if (clean.name.length < 3 || clean.name.length > 60) fail(400, 'Escribe el nombre completo (3 a 60 letras).');
  if (!/^[\p{Script=Latin}\p{M} '’.\-]+$/u.test(clean.name)) fail(400, 'El nombre solo puede tener letras, espacios, apóstrofos y guiones.');
  if (clean.email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.email)) fail(400, 'Ese correo no es válido.');
  return clean;
}

/** Un administrador no toca cuentas de administración ajenas. */
const manages = (actor, target) => actor.role === 'superadmin' || target.role === 'student' || target.id === actor.id;

export function createUsers(db, { now = Date.now } = {}) {
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);

  const get = (id) => one('SELECT id, email, name, role, status, created_at, last_login_at FROM users WHERE id = ?', Number(id) || 0);

  const endSessions = (id) => { run('DELETE FROM sessions WHERE user_id = ?', id); };
  const dropResets = (id) => { run('DELETE FROM password_resets WHERE user_id = ? AND used_at IS NULL', id); };

  /** La cuenta, si actor puede tocarla. */
  function assertCanManage(actor, id) {
    const target = get(id) ?? fail(404, 'Esa cuenta no existe.');
    if (!manages(actor, target)) fail(403, 'Solo un superadministrador puede tocar esa cuenta.');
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

  /** Todo lo que la persona ha hecho en los cursos. "Inscrita" = con alguna actividad. */
  function learning(id) {
    const done = new Set(all('SELECT lesson_id FROM completions WHERE user_id = ?', id).map((r) => r.lesson_id));
    const submitted = all("SELECT kind, target, score, passed, created_at, submitted_at FROM attempts WHERE user_id = ? AND submitted_at IS NOT NULL AND kind IN ('quiz', 'exercise', 'exam') ORDER BY submitted_at DESC", id);
    const certificates = all('SELECT * FROM certificates WHERE user_id = ? ORDER BY issued_at DESC', id);
    const modules = all('SELECT id, course_id, exam_key, title FROM modules ORDER BY position, id');
    const lessons = all('SELECT module_id, key, title, status FROM lessons ORDER BY position, id');
    const byLesson = new Map(lessons.map((l) => [l.key, l]));
    const byExam = new Map(modules.map((m) => [m.exam_key, m]));
    const moduleOf = (a) => (a.kind === 'exam' ? byExam.get(a.target) : modules.find((m) => m.id === byLesson.get(a.target)?.module_id));
    const attempts = submitted.map((a) => ({
      kind: a.kind, target: a.target, score: a.score, passed: Boolean(a.passed), at: a.submitted_at,
      label: (a.kind === 'exam' ? byExam.get(a.target)?.title : byLesson.get(a.target)?.title) ?? `${a.target} (ya no existe)`,
      courseId: moduleOf(a)?.course_id ?? null,
    }));

    const courses = all('SELECT id, title, status FROM courses ORDER BY position, id').map((course) => {
      const own = modules.filter((m) => m.course_id === course.id);
      const ids = new Set(own.map((m) => m.id));
      const inCourse = lessons.filter((l) => ids.has(l.module_id));
      // Cuenta lo publicado; en un curso sin nada publicado, todo.
      const counted = inCourse.some((l) => l.status === 'published') ? inCourse.filter((l) => l.status === 'published') : inCourse;
      const mine = attempts.filter((a) => a.courseId === course.id);
      const active = mine.length || inCourse.some((l) => done.has(l.key)) || certificates.some((c) => c.course_id === course.id);
      if (!active) return null;

      const grades = new Map();
      for (const a of mine) {
        const key = `${a.kind}:${a.target}`;
        const grade = grades.get(key) ?? { kind: a.kind, label: a.label, attempts: 0, best: 0, passed: false, last: a.at };
        grades.set(key, { ...grade, attempts: grade.attempts + 1, best: Math.max(grade.best, a.score), passed: grade.passed || a.passed });
      }
      const completed = counted.filter((l) => done.has(l.key)).length;
      return {
        id: course.id, title: course.title, status: course.status,
        completed, total: counted.length, percent: counted.length ? Math.round((completed / counted.length) * 100) : 0,
        modules: own.map((m) => {
          const list = counted.filter((l) => l.module_id === m.id);
          const exam = grades.get(`exam:${m.exam_key}`);
          return {
            title: m.title, completed: list.filter((l) => done.has(l.key)).length, total: list.length,
            examBest: exam?.best ?? null, examPassed: exam?.passed ?? false,
          };
        }),
        grades: [...grades.values()].toSorted((a, b) => a.label.localeCompare(b.label, 'es')),
      };
    }).filter(Boolean);

    return { courses, attempts, certificates };
  }

  return {
    get,
    endSessions,
    assertCanManage,
    learning,
    canManage: (actor, id) => Boolean(get(id)) && manages(actor, get(id)),

    /** filters: name, email, status, role, from y to (AAAA-MM-DD, UTC). query: el de tableQuery. */
    list({ name = '', email = '', status = '', role = '', from = '', to = '' }, query) {
      const since = day(from);
      const until = day(to) + DAY;
      const rows = all(`SELECT id, email, name, role, status, created_at, COALESCE(last_login_at, 0) AS last_login_at FROM users
        WHERE (?1 = '' OR status = ?1) AND (?2 = '' OR role = ?2) ORDER BY id`, status, role)
        .filter((u) => plain(u.name).includes(plain(name)) && plain(u.email).includes(plain(email))
          && !(u.created_at < since) && !(u.created_at >= until));
      return paginate(rows, { ...query, q: '', filters: {} });
    },

    /** Lo ocurrido con una cuenta. Sin audit (quien mira no puede verlo) solo sale lo académico. */
    history(id, audit) {
      const user = get(id);
      if (!user) return [];
      const { attempts, certificates } = learning(user.id);
      const titles = new Map(all('SELECT key, title FROM lessons').map((l) => [l.key, l.title]));
      const events = [{ at: user.created_at, action: 'Registro', detail: '' }];
      if (user.last_login_at) events.push({ at: user.last_login_at, action: 'Último acceso', detail: '' });
      for (const row of all('SELECT lesson_id, completed_at FROM completions WHERE user_id = ?', user.id)) {
        events.push({ at: row.completed_at, action: 'Lección completada', detail: titles.get(row.lesson_id) ?? row.lesson_id });
      }
      for (const a of attempts) {
        events.push({ at: a.at, action: 'Evaluación enviada', detail: `${a.label}: ${a.score}% (${a.passed ? 'aprobada' : 'no aprobada'})` });
      }
      for (const c of certificates) {
        events.push({ at: c.issued_at, action: 'Certificado emitido', detail: `${c.course_title ?? ''} (${c.code})` });
        if (c.revoked_at !== null) events.push({ at: c.revoked_at, action: 'Certificado revocado', detail: c.code });
      }
      if (audit) {
        const entries = new Map([...audit.list({ target: `user:${user.id}`, limit: 500 }).rows, ...audit.list({ actorId: user.id, limit: 500 }).rows]
          .map((e) => [e.id, e]));
        for (const e of entries.values()) {
          const result = { ok: '', denied: ' (denegado)', error: ' (error)' }[e.result];
          events.push({ at: e.at, action: e.action, detail: `${e.actor_email || 'sin sesión'} → ${e.target || '—'}${result}` });
        }
      }
      return events.toSorted((a, b) => b.at - a.at);
    },

    setStatus(actor, id, status) {
      require(actor, 'users.status');
      if (!STATUSES.includes(status)) fail(400, 'Ese estado no existe.');
      return transaction(db, () => {
        const target = assertCanManage(actor, id);
        if (status !== 'active') {
          if (target.id === actor.id) fail(409, 'No puedes desactivar tu propia cuenta.');
          keepOneSuperadmin(target);
          endSessions(target.id);
          dropResets(target.id);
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
        dropResets(target.id);
        return { ...target, role };
      });
    },

    update(actor, id, data) {
      require(actor, 'users.edit');
      return transaction(db, () => {
        const target = assertCanManage(actor, id);
        const clean = cleanProfile(data);
        if (one('SELECT 1 FROM users WHERE email = ? AND id <> ?', clean.email, target.id)) fail(409, 'Ya existe una cuenta con ese correo.');
        run('UPDATE users SET name = ?, email = ? WHERE id = ?', clean.name, clean.email, target.id);
        if (clean.email !== target.email) dropResets(target.id);
        return { ...target, ...clean };
      });
    },

    /** Ficha de un solo uso; en la base solo queda su resumen. Anula las anteriores. */
    createReset(actor, id) {
      require(actor, 'users.reset');
      return transaction(db, () => {
        const target = assertCanManage(actor, id);
        if (target.status !== 'active') fail(409, 'Activa la cuenta antes de crear el enlace.');
        const token = randomBytes(32).toString('hex');
        const expiresAt = now() + RESET_MS;
        dropResets(target.id);
        run('INSERT INTO password_resets (token_hash, user_id, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?)',
          sha256(token), target.id, actor.id, now(), expiresAt);
        return { token, expiresAt, user: target };
      });
    },

    /**
     * Enlace de recuperación pedido por la propia persona (created_by NULO). Solo para cuentas
     * activas; si el correo no existe o está inactivo devuelve null sin decir por qué.
     */
    createSelfReset(email) {
      const clean = String(typeof email === 'string' ? email : '').trim().toLowerCase();
      if (!clean || clean.length > 120) return null;
      const target = one("SELECT id, email, name FROM users WHERE email = ? AND status = 'active'", clean);
      if (!target) return null;
      return transaction(db, () => {
        const token = randomBytes(32).toString('hex');
        const expiresAt = now() + RESET_MS;
        dropResets(target.id);
        run('INSERT INTO password_resets (token_hash, user_id, created_by, created_at, expires_at) VALUES (?, ?, NULL, ?, ?)',
          sha256(token), target.id, now(), expiresAt);
        return { token, expiresAt, user: target };
      });
    },

    /** La persona elige su contraseña con la ficha. Se cierran todas sus sesiones. */
    useReset(token, password) {
      if (typeof password !== 'string' || password.length < 10 || password.length > 128) fail(400, 'La contraseña necesita entre 10 y 128 caracteres.');
      return transaction(db, () => {
        const reset = one('SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?', sha256(String(token)), now())
          ?? fail(400, BAD_LINK);
        const target = get(reset.user_id);
        if (target?.status !== 'active') fail(400, BAD_LINK);
        // Un enlace pedido por un administrador vale mientras quien lo creó siga pudiendo crearlo.
        // Uno pedido por la propia persona (created_by NULO) no depende de ningún administrador.
        if (reset.created_by !== null) {
          const creator = get(reset.created_by);
          if (creator?.status !== 'active' || !can(creator, 'users.reset') || !manages(creator, target)) fail(400, BAD_LINK);
        }
        checkPassword(password, target);
        const hash = hashPassword(password);
        run('UPDATE password_resets SET used_at = ? WHERE token_hash = ?', now(), reset.token_hash);
        run('UPDATE users SET password = ? WHERE id = ?', hash, target.id);
        endSessions(target.id);
        return target;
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

/** Ejecuta un cambio y deja constancia si las reglas lo rechazan. audit: el del manejador de route. */
export function auditRefusal(audit, action, id, change) {
  try {
    return change();
  } catch (error) {
    if (error.status === 403 || error.status === 409) {
      audit(action, { target: `user:${id}`, result: 'denied', detail: { reason: error.message } });
    }
    throw error;
  }
}
