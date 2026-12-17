// El panel de cursos y certificados de principio a fin contra el servidor compilado:
// lo creado en el panel funciona en el sitio público, y cada acción comprueba permisos y queda auditada.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { startServer } from './helpers/server.js';

let server;
let call;
let admin;
let student;
before(async () => {
  server = await startServer(4530);
  call = server.call;
  admin = await signUp('admin@example.com', 'admin');
  student = await signUp('alumna@example.com');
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

const API = '/api/admin/content';
/** Petición del panel que debe salir bien. */
async function send(path, body = {}, method = 'POST') {
  const response = await call(API + path, { cookie: admin, body, method });
  assert.equal(response.status, 200, `${method} ${path}: ${JSON.stringify(response.data)}`);
  return response.data;
}
const page = async (path, cookie = admin) => {
  const response = await call(path, { cookie });
  assert.equal(response.status, 200, path);
  return response.text;
};

const choice = { type: 'choice', q: '¿Cuánto es 1+1?', options: ['dos', 'tres'], answer: 0, why: 'Suma.' };
const ids = {};

test('a course created in the panel works on the public site end to end', async () => {
  ids.course = (await send('/courses', { title: 'Curso del panel', slug: 'panel', description: 'Creado desde el panel.' })).id;
  ids.module = (await send(`/courses/${ids.course}/modules`, { slug: 'redes', title: 'Redes', weeks: 'Semana 1', icon: 'cloud', description: 'Lo básico.' })).id;
  ids.lesson = (await send(`/modules/${ids.module}/lessons`, {
    slug: 'leccion-1', title: 'Qué es una red', short: 'Redes', icon: 'signal', objectives: ['Saber qué es una red.'],
    explanation: '<p onclick="x()">Una red une equipos.</p><script>alert(1)</script>',
    diagram: '<svg viewBox="0 0 10 10"><rect x="1" y="1" width="2" height="2" onload="x()"></rect></svg>',
    analogy: 'Como el correo.', definition: 'Equipos conectados.', code: 'Console.WriteLine("hola");', output: 'hola', warning: 'Ojo.', runnable: false,
  })).id;
  await send(`/lessons/${ids.lesson}/questions`, { scope: 'quiz', items: [choice] }, 'PUT');
  await send(`/lessons/${ids.lesson}/questions`, { scope: 'exercise', items: [{ type: 'output', prompt: '¿Qué escribe?', code: 'Console.Write(1);', answer: '1', why: 'Escribe 1.' }] }, 'PUT');
  await send(`/modules/${ids.module}/exam`, { items: [choice] }, 'PUT');

  assert.equal((await call('/redes/leccion-1')).status, 404, 'un borrador no se ve');
  await send(`/lessons/${ids.lesson}/status`, { status: 'published' });
  await send(`/courses/${ids.course}/status`, { status: 'published' });

  assert.match(await page('/', undefined), /href="\/redes\/leccion-1"/);
  const lesson = await page('/redes/leccion-1', undefined);
  assert.match(lesson, /<h1>Qué es una red<\/h1>/);
  for (const text of ['Una red une equipos.', 'Como el correo.', 'Equipos conectados.', 'Ojo.', '<rect x="1"']) assert.ok(lesson.includes(text), text);
  assert.ok(!/alert\(1\)|onclick="x\(\)"|onload="x\(\)"/.test(lesson));
  assert.match(await page('/redes/examen', undefined), /Examen de la fase 1/);

  const answer = async (kind, target, pick) => {
    const attempt = await call('/api/attempts', { cookie: student, body: { kind, target } });
    assert.equal(attempt.status, 200, JSON.stringify(attempt.data));
    const answers = attempt.data.questions.map(pick);
    const result = await call(`/api/attempts/${attempt.data.attemptId}`, { cookie: student, body: { answers } });
    assert.equal(result.data.passed, true, JSON.stringify(result.data));
  };
  await answer('quiz', 'redes/leccion-1', (q) => q.options.indexOf('dos'));
  await answer('exercise', 'redes/leccion-1', () => '1');
  assert.equal((await call('/api/complete', { cookie: student, body: { lesson: 'redes/leccion-1' } })).status, 200);
  const examKey = sql('SELECT exam_key FROM modules WHERE id = ?', ids.module)[0].exam_key;
  await answer('exam', examKey, (q) => q.options.indexOf('dos'));

  const progress = (await call('/api/me', { cookie: student })).data.progress;
  ids.code = progress.certificates[ids.course].code;
  const pdf = await call(`/api/certificate.pdf?curso=${ids.course}`, { cookie: student });
  assert.equal(pdf.type, 'application/pdf');
  assert.match(await page(`/verificar/${ids.code}`, undefined), /Certificado válido/);
});

test('the panel pages show what was created, with its results and statistics', async () => {
  assert.match(await page('/admin/cursos'), /Curso del panel/);
  assert.match(await page('/admin/cursos'), /href="\/admin\/certificados"/);
  const course = await page(`/admin/cursos/${ids.course}`);
  for (const text of ['Redes', 'Qué es una red', 'Publicado']) assert.ok(course.includes(text), text);
  assert.match(await page(`/admin/cursos/modulo/${ids.module}`), /¿Cuánto es 1\+1\?/);
  const lesson = await page(`/admin/cursos/leccion/${ids.lesson}`);
  assert.match(lesson, /¿Cuánto es 1\+1\?/);
  assert.match(lesson, /Una red une equipos\./);
  const results = await page(`/admin/cursos/${ids.course}/resultados`);
  assert.match(results, /alumna@example\.com/);
  assert.match(results, /3 resultados/);
  assert.match(await page(`/admin/cursos/${ids.course}/estadisticas`), /Qué es una red/);
  assert.match(await page('/admin/cursos/inconsistencias'), /Inconsistencias/);
  assert.match(await page('/admin'), /href="\/admin\/cursos"/);
  for (const path of ['/admin/cursos/999', '/admin/cursos/leccion/999', '/admin/cursos/modulo/999', '/admin/certificados/CS-NADA']) {
    assert.equal((await call(path, { cookie: admin })).status, 404, path);
  }
});

test('editing, ordering, unpublishing and archiving reach the site', async () => {
  await send(`/courses/${ids.course}`, { title: 'Curso renombrado' });
  await send(`/modules/${ids.module}`, { title: 'Redes y protocolos' });
  await send(`/lessons/${ids.lesson}`, { title: 'La red' });
  const second = (await send(`/modules/${ids.module}/lessons`, { slug: 'leccion-2', title: 'Protocolos', short: 'Protocolos', explanation: '<p>Reglas.</p>' })).id;
  await send(`/lessons/${second}/status`, { status: 'published' });
  await send(`/lessons/${second}/move`, { direction: 'up' });
  const home = await page('/', undefined);
  assert.ok(home.includes('Curso renombrado') && home.includes('Redes y protocolos'));
  assert.ok(home.indexOf('/redes/leccion-2') < home.indexOf('/redes/leccion-1'));
  assert.match(await page('/redes/leccion-1', undefined), /<h1>La red<\/h1>/);
  // El certificado emitido no cambia al renombrar el curso.
  assert.match(await page(`/verificar/${ids.code}`, undefined), /Curso del panel/);

  for (const status of ['draft', 'archived']) {
    await send(`/courses/${ids.course}/status`, { status });
    assert.equal((await call('/redes/leccion-1')).status, 404);
    assert.ok(!(await page('/', undefined)).includes('/redes/'));
  }
  await send(`/courses/${ids.course}/status`, { status: 'published' });
  assert.equal((await call('/redes/leccion-1')).status, 200);
});

test('deleting needs the phrase and the own password', async () => {
  const lesson = sql("SELECT id FROM lessons WHERE key = 'redes/leccion-2'")[0].id;
  const remove = (body) => call(`${API}/lessons/${lesson}`, { cookie: admin, method: 'DELETE', body });
  assert.equal((await remove({})).status, 400);
  assert.equal((await remove({ confirm: 'ELIMINAR', password: 'no-es-esta-1' })).status, 403);
  assert.equal((await call('/redes/leccion-2')).status, 200);
  assert.equal((await remove({ confirm: 'ELIMINAR', password })).status, 200);
  assert.equal((await call('/redes/leccion-2')).status, 404);
  const again = await call(`${API}/modules/${ids.module}/lessons`, { cookie: admin, body: { slug: 'leccion-2', title: 'x', short: 'x' } });
  assert.equal(again.status, 409);
  assert.equal(again.data.suggestion, 'leccion-2-2');

  const extra = (await send(`/courses/${ids.course}/modules`, { slug: 'extra', title: 'Extra' })).id;
  await send(`/modules/${extra}/move`, { direction: 'up' });
  assert.equal((await call(`${API}/modules/${extra}`, { cookie: admin, method: 'DELETE', body: {} })).status, 400);
  await send(`/modules/${extra}`, { confirm: 'ELIMINAR', password }, 'DELETE');
});

test('certificates are listed, revoked and restored, and verification reflects it', async () => {
  const list = await page('/admin/certificados?q=alumna');
  assert.ok(list.includes(ids.code));
  assert.match(list, /Editar diseño del certificado/);
  const detail = await page(`/admin/certificados/${ids.code}`);
  assert.match(detail, /Curso del panel/);
  assert.match(detail, /data-issued-certificate-pdf/);
  const pdf = await call(`${API}/certificates/${ids.code}/pdf`, { cookie: admin });
  assert.equal(pdf.type, 'application/pdf');

  const revoke = (body) => call(`${API}/certificates/${ids.code}/revoke`, { cookie: admin, body });
  assert.equal((await revoke({})).status, 400);
  assert.equal((await revoke({ confirm: 'REVOCAR', password: 'no-es-esta-1' })).status, 403);
  assert.equal((await revoke({ confirm: 'REVOCAR', password })).status, 200);
  const verification = await call(`/verificar/${ids.code}`);
  assert.equal(verification.status, 404);
  assert.match(verification.text, /revocado/);
  assert.ok(!verification.text.includes('Ana Pérez'));
  assert.match(await page('/certificado', student), /fue revocado/);
  assert.equal((await call(`/api/certificate.pdf?curso=${ids.course}`, { cookie: student })).status, 403);
  assert.match(await page('/admin/certificados?estado=revocado'), new RegExp(ids.code));

  await send(`/certificates/${ids.code}/restore`, { confirm: 'RESTAURAR', password });
  assert.match(await page(`/verificar/${ids.code}`, undefined), /Certificado válido/);
  assert.ok(!(await page('/certificado', student)).includes('fue revocado'));
});

test('a missing certificate can be issued from the inconsistencies page', async () => {
  sql('DELETE FROM certificates WHERE code = ?', ids.code);
  assert.match(await page('/admin/cursos/inconsistencias'), /Emitir certificado/);
  const user = sql("SELECT id FROM users WHERE email = 'alumna@example.com'")[0].id;
  await send('/certificates/issue', { userId: user, courseId: ids.course });
  assert.equal(sql('SELECT COUNT(*) AS n FROM certificates WHERE user_id = ?', user)[0].n, 1);
  assert.equal((await call(`${API}/certificates/issue`, { cookie: admin, body: { userId: user, courseId: ids.course } })).status, 409);
});

test('students and visitors cannot reach any of it; bad input is refused; changes are audited', async () => {
  const attempts = [
    ['/courses', 'POST'], [`/courses/${ids.course}`, 'POST'], [`/courses/${ids.course}/status`, 'POST'], [`/courses/${ids.course}/modules`, 'POST'],
    [`/modules/${ids.module}`, 'DELETE'], [`/modules/${ids.module}/move`, 'POST'], [`/modules/${ids.module}/exam`, 'PUT'], [`/modules/${ids.module}/lessons`, 'POST'],
    [`/lessons/${ids.lesson}`, 'POST'], [`/lessons/${ids.lesson}`, 'DELETE'], [`/lessons/${ids.lesson}/status`, 'POST'], [`/lessons/${ids.lesson}/questions`, 'PUT'],
    ['/certificates/X/revoke', 'POST'], ['/certificates/X/restore', 'POST'], ['/certificates/issue', 'POST'],
  ];
  for (const [path, method] of attempts) {
    assert.equal((await call(API + path, { cookie: student, method, body: {} })).status, 404, `${method} ${path}`);
    assert.equal((await call(API + path, { method, body: {} })).status, 401, `${method} ${path}`);
  }
  for (const path of ['/admin/cursos', `/admin/cursos/${ids.course}`, `/admin/cursos/${ids.course}/resultados`, '/admin/certificados']) {
    assert.equal((await call(path, { cookie: student })).status, 404, path);
  }
  assert.equal((await call(`${API}/certificates/${ids.code}/pdf`, { cookie: student })).status, 404);
  assert.equal((await call(`${API}/courses`, { cookie: admin, body: { title: '', slug: 'x' } })).status, 400);
  assert.equal((await call(`${API}/lessons/${ids.lesson}/status`, { cookie: admin, body: { status: 'otro' } })).status, 400);
  assert.equal((await call(`${API}/lessons/${ids.lesson}/questions`, { cookie: admin, method: 'PUT', body: { scope: 'exam', items: [] } })).status, 400);

  const actions = sql("SELECT DISTINCT action FROM audit WHERE result = 'ok' AND actor_email = 'admin@example.com'").map((r) => r.action);
  for (const action of ['content.course.create', 'content.course.update', 'content.course.status', 'content.module.create', 'content.module.update',
    'content.module.move', 'content.module.delete', 'content.lesson.create', 'content.lesson.update', 'content.lesson.status', 'content.lesson.move',
    'content.lesson.delete', 'content.questions.update', 'certificate.revoke', 'certificate.restore', 'certificate.issue']) {
    assert.ok(actions.includes(action), action);
  }
});
