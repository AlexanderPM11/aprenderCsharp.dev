// Los datos de la portada del panel. Todo se cuenta al pedirlo; las fechas van en UTC.
// Las cuentas borradas desaparecen también de las series: su actividad se borra con ellas.
const DAY = 86_400_000;
const NEW_DAYS = 30;

const month = (at) => new Date(at).toISOString().slice(0, 7);
const date = (at) => new Date(at).toISOString().slice(0, 10);

/** audit y backups dicen si quien mira puede ver el registro y las copias. */
export function dashboard(db, { now = Date.now(), audit = false, backups = false } = {}) {
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const count = (sql, ...args) => one(sql, ...args).n;
  const since = now - NEW_DAYS * DAY;

  const users = { total: 0, active: 0, inactive: 0, suspended: 0, recent: count('SELECT COUNT(*) AS n FROM users WHERE created_at > ?', since) };
  for (const row of all('SELECT status, COUNT(*) AS n FROM users GROUP BY status')) {
    users[row.status] = row.n;
    users.total += row.n;
  }

  const totalCourses = count('SELECT COUNT(*) AS n FROM courses');
  const published = count("SELECT COUNT(*) AS n FROM courses WHERE status = 'published'");
  const questions = (scope, column) => count(`SELECT COUNT(DISTINCT ${column}) AS n FROM questions WHERE scope = ?`, scope);
  const evaluations = {
    quizzes: questions('quiz', 'lesson_id'), exercises: questions('exercise', 'lesson_id'), exams: questions('exam', 'module_id'),
  };

  const joined = all('SELECT created_at FROM users').map((r) => r.created_at);
  const today = new Date(now);
  const months = Array.from({ length: 12 }, (_, i) => {
    const label = month(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 11 + i, 1));
    return {
      label,
      added: joined.filter((at) => month(at) === label).length,
      total: joined.filter((at) => month(at) <= label).length,
    };
  });

  // Uso: evaluaciones enviadas y lecciones completadas, y cuántas personas distintas hubo cada día.
  const events = all(`SELECT user_id, submitted_at AS at FROM attempts WHERE submitted_at > ?1
    UNION ALL SELECT user_id, completed_at AS at FROM completions WHERE completed_at > ?1`, since - DAY);
  const days = Array.from({ length: NEW_DAYS }, (_, i) => {
    const label = date(now - (NEW_DAYS - 1 - i) * DAY);
    const list = events.filter((e) => date(e.at) === label);
    return { label, actions: list.length, people: new Set(list.map((e) => e.user_id)).size };
  });

  const recent = [
    ...all('SELECT id, name, created_at AS at FROM users ORDER BY created_at DESC LIMIT 8')
      .map((r) => ({ at: r.at, text: `Cuenta nueva: ${r.name}`, href: `/admin/usuarios/${r.id}` })),
    ...all('SELECT u.id, u.name, c.course_title AS title, c.issued_at AS at FROM certificates c JOIN users u ON u.id = c.user_id ORDER BY c.issued_at DESC LIMIT 8')
      .map((r) => ({ at: r.at, text: `Certificado de ${r.title ?? 'un curso'} para ${r.name}`, href: `/admin/usuarios/${r.id}` })),
    ...all("SELECT u.id, u.name, a.target, a.score, a.submitted_at AS at FROM attempts a JOIN users u ON u.id = a.user_id WHERE a.kind = 'exam' AND a.submitted_at IS NOT NULL ORDER BY a.submitted_at DESC LIMIT 8")
      .map((r) => ({ at: r.at, text: `${r.name} envió un examen: ${r.score}%`, href: `/admin/usuarios/${r.id}/intentos` })),
    ...(audit ? all('SELECT at, actor_email, action, target, result FROM audit ORDER BY id DESC LIMIT 8')
      .map((r) => ({ at: r.at, text: `${r.actor_email || 'Sin sesión'}: ${r.action}${r.target ? ` (${r.target})` : ''}${r.result === 'ok' ? '' : ' · denegado o con error'}`, href: '/admin/auditoria' })) : []),
  ].toSorted((a, b) => b.at - a.at).slice(0, 10);

  return {
    users,
    courses: { total: totalCourses, published, unpublished: totalCourses - published },
    lessons: {
      total: count('SELECT COUNT(*) AS n FROM lessons'),
      published: count("SELECT COUNT(*) AS n FROM lessons WHERE status = 'published'"),
    },
    evaluations: { ...evaluations, total: evaluations.quizzes + evaluations.exercises + evaluations.exams },
    completedCourses: count('SELECT COUNT(*) AS n FROM certificates WHERE revoked_at IS NULL'),
    certificates: {
      valid: count('SELECT COUNT(*) AS n FROM certificates WHERE revoked_at IS NULL'),
      revoked: count('SELECT COUNT(*) AS n FROM certificates WHERE revoked_at IS NOT NULL'),
    },
    months,
    days,
    recent,
    // Las copias son tareas en segundo plano cuyo tipo empieza por "backup".
    backups: backups ? all("SELECT type, status, message, created_at AS createdAt, started_at AS startedAt, finished_at AS finishedAt FROM jobs WHERE type LIKE 'backup%' ORDER BY id DESC LIMIT 5")
      .map((row) => ({ ...row })) : null,
  };
}
