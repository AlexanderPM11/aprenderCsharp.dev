// Datos y ajustes contra el servidor compilado: permisos, confirmación reforzada y efecto real.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { startServer } from './helpers/server.js';

let server;
let call;
before(async () => {
  server = await startServer(4540);
  call = server.call;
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
async function signUp(email, role = 'student', name = 'Ana Pérez') {
  const response = await call('/api/auth/register', { body: { name, email, password } });
  assert.equal(response.status, 200, JSON.stringify(response.data));
  if (role !== 'student') sql('UPDATE users SET role = ? WHERE email = ?', role, email);
  return response.cookie.split(';')[0];
}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWVx3QAAAABJRU5ErkJggg==', 'base64');
const b64 = (text) => Buffer.from(text).toString('base64');

let admin;
let boss;
test('only the right roles reach data and settings', async () => {
  const student = await signUp('alumna@example.com');
  admin = await signUp('admin@example.com', 'admin', 'Admin Uno');
  boss = await signUp('jefa@example.com', 'superadmin', 'Jefa Uno');
  for (const path of ['/admin/datos', '/admin/ajustes', '/api/admin/datos/export?dataset=users&format=csv']) {
    assert.equal((await call(path, { cookie: student })).status, 404, path);
  }
  const page = await call('/admin/datos', { cookie: admin });
  assert.equal(page.status, 200);
  assert.match(page.text, /Esto no es un respaldo/);
  assert.match(page.text, /export\?dataset=users&(amp;)?format=xlsx/);
  assert.doesNotMatch(page.text, /data-import/);
  assert.match((await call('/admin/datos', { cookie: boss })).text, /data-import/);
  assert.match(page.text, /href="\/admin\/ajustes"/);
  assert.equal((await call('/admin/ajustes', { cookie: admin })).status, 200);
});

test('exports download with the right type, are audited, and neutralise formulas', async () => {
  await signUp('formula@example.com', 'student', 'Eva Gómez');
  sql("UPDATE users SET name = '=HYPERLINK(1)' WHERE email = 'formula@example.com'");
  const csv = await call('/api/admin/datos/export?dataset=users&format=csv', { cookie: admin });
  assert.equal(csv.status, 200);
  assert.match(csv.type, /text\/csv/);
  assert.match(csv.text, /'=HYPERLINK\(1\)/);
  assert.doesNotMatch(csv.text, /password|[0-9a-f]{64}/i);
  const xlsx = await call('/api/admin/datos/export?dataset=statistics&format=xlsx', { cookie: admin });
  assert.equal(xlsx.data.subarray(0, 2).toString(), 'PK');
  assert.equal((await call('/api/admin/datos/export?dataset=sessions&format=csv', { cookie: admin })).status, 404);
  assert.deepEqual(sql("SELECT target, result FROM audit WHERE action = 'data.export' ORDER BY id").map((r) => `${r.target} ${r.result}`),
    ['data:users ok', 'data:statistics ok']);
});

test('an import needs a superadmin, previews without writing and confirms with phrase and password', async () => {
  const request = { type: 'users', format: 'csv', content: b64('Nombre,Correo\nLuis Gómez,luis@example.com\nAna Pérez,alumna@example.com\nX,malo\n') };
  assert.equal((await call('/api/admin/datos/preview', { cookie: admin, body: request })).status, 403);
  const preview = await call('/api/admin/datos/preview', { cookie: boss, body: request });
  assert.equal(preview.status, 200);
  assert.deepEqual([preview.data.create, preview.data.duplicates.length, preview.data.errors.length], [1, 1, 1]);
  assert.equal(sql("SELECT 1 FROM users WHERE email = 'luis@example.com'").length, 0);

  const good = { ...request, content: b64('Nombre,Correo\nLuis Gómez,luis@example.com\n') };
  assert.equal((await call('/api/admin/datos/import', { cookie: admin, body: { ...good, confirm: 'IMPORTAR', password } })).status, 403);
  assert.equal((await call('/api/admin/datos/import', { cookie: boss, body: good })).status, 400);
  assert.equal((await call('/api/admin/datos/import', { cookie: boss, body: { ...good, confirm: 'IMPORTAR', password: 'mala-clave-99' } })).status, 403);
  assert.equal((await call('/api/admin/datos/import', { cookie: boss, body: { ...request, confirm: 'IMPORTAR', password } })).status, 400);
  assert.equal(sql("SELECT 1 FROM users WHERE email = 'luis@example.com'").length, 0);
  const done = await call('/api/admin/datos/import', { cookie: boss, body: { ...good, confirm: 'IMPORTAR', password } });
  assert.equal(done.status, 200, JSON.stringify(done.data));
  assert.equal(done.data.created, 1);
  assert.equal(sql("SELECT role FROM users WHERE email = 'luis@example.com'")[0].role, 'student');
  // El intento con errores también queda anotado.
  assert.deepEqual(sql("SELECT result FROM audit WHERE action = 'data.import' ORDER BY id").map((r) => r.result), ['error', 'ok']);
  assert.equal(sql("SELECT COUNT(*) AS n FROM notifications WHERE title LIKE 'Importaci%'")[0].n, 1);
  assert.equal((await call('/api/auth/login', { body: { email: 'luis@example.com', password: 'x'.repeat(12) } })).status, 401);
});

test('general settings take effect on the site and security ones need the reinforced confirmation', async () => {
  const save = (cookie, values) => call('/api/admin/settings', { cookie, body: { values } });
  assert.equal((await save(admin, { 'site.name': 'Academia Norte', 'site.description': 'Cursos "claros" <b>', 'site.contactEmail': 'hola@norte.edu', 'site.announcement': 'Cerrado el lunes' })).status, 200);
  const home = await call('/');
  assert.match(home.text, /<span>Academia Norte<\/span>/);
  assert.match(home.text, /<meta name="description" content="Cursos &quot;claros&quot; <b>"/);
  assert.match(home.text, /href="mailto:hola@norte\.edu"/);
  assert.match(home.text, /Cerrado el lunes/);
  assert.equal((await save(admin, { 'site.contactEmail': 'mal' })).status, 400);
  assert.equal((await save(admin, { 'access.registrationOpen': false })).status, 403);
  assert.equal((await save(boss, { 'access.registrationOpen': false })).status, 400);

  assert.equal((await save(admin, { 'identity.accentLight': '#1d4ed8', 'identity.accentDark': '#93c5fd' })).status, 200);
  assert.match((await call('/')).text, /light-dark\(#1d4ed8, #93c5fd\)/);

  const security = (cookie, extra = {}) => call('/api/admin/settings/security', { cookie, body: { values: { 'access.allowedEmailDomains': 'norte.edu' }, ...extra } });
  assert.equal((await security(admin, { confirm: 'CAMBIAR SEGURIDAD', password })).status, 403);
  assert.equal((await security(boss)).status, 400);
  assert.equal((await security(boss, { confirm: 'CAMBIAR SEGURIDAD', password })).status, 200);
  const refused = await call('/api/auth/register', { body: { name: 'Otra Persona', email: 'otra@example.com', password } });
  assert.equal(refused.status, 403);
  assert.equal((await call('/api/auth/register', { body: { name: 'Otra Persona', email: 'otra@norte.edu', password } })).status, 200);

  const changes = sql("SELECT detail FROM audit WHERE action = 'settings.update' ORDER BY id").map((r) => JSON.parse(r.detail).changes);
  assert.deepEqual(changes[0]['site.name'], ['Aprende C#', 'Academia Norte']);
  assert.deepEqual(Object.keys(changes.at(-1)), ['access.allowedEmailDomains']);
  const page = (await call('/admin/ajustes', { cookie: boss })).text;
  assert.match(page, /value="Academia Norte"/);
  assert.doesNotMatch(page, /password|BACKUP_KEY|secret/i);
});

test('the logo is validated, served from files, shown on the site and removable; paths cannot escape', async () => {
  const upload = (cookie, body, type = 'application/octet-stream') => call('/api/admin/settings/logo', { cookie, method: 'POST', body: undefined, headers: { 'content-type': type }, ...(body ? { raw: body } : {}) });
  void upload;
  const post = (cookie, body) => fetch(`${server.base}/api/admin/settings/logo`, { method: 'POST', headers: { cookie, 'content-type': 'application/octet-stream' }, body });
  assert.equal((await post(admin, Buffer.from('<svg onload=alert(1)>'))).status, 400);
  assert.equal((await fetch(`${server.base}/api/admin/settings/logo`, { method: 'POST', headers: { cookie: admin, 'content-type': 'image/png' }, body: PNG })).status, 415);
  const saved = await post(admin, PNG);
  assert.equal(saved.status, 200, await saved.text());
  const [name] = readdirSync(join(server.folder, 'files'));
  assert.match(name, /^logo-[0-9a-f]{12}\.png$/);
  assert.match((await call('/')).text, new RegExp(`<img src="/files/${name}"`));
  const served = await call(`/files/${name}`);
  assert.equal(served.status, 200);
  assert.equal(served.type, 'image/png');
  assert.deepEqual(served.data, PNG);
  for (const path of ['/files/../course.db', '/files/..%2Fcourse.db', '/files/%2e%2e/course.db', '/files/logo.svg', '/files/nada.png', '/files/.hidden.png']) {
    assert.equal((await call(path)).status, 404, path);
  }
  const removed = await call('/api/admin/settings/logo', { cookie: admin, method: 'DELETE' });
  assert.equal(removed.status, 200, JSON.stringify(removed.data));
  assert.deepEqual(readdirSync(join(server.folder, 'files')), []);
  assert.doesNotMatch((await call('/')).text, /\/files\//);
  assert.equal((await call(`/files/${name}`)).status, 404);
});

test('the certificate PDF follows the settings and can be previewed and edited in the panel', async () => {
  const cookie = await signUp('graduada@norte.edu', 'student', 'Gabi Soto');
  const me = sql("SELECT id FROM users WHERE email = 'graduada@norte.edu'")[0].id;
  sql("INSERT INTO certificates (code, user_id, course_id, name, issued_at, course_title, lesson_count, exam_count) VALUES ('CS-ZZZZ-0001', ?, 1, 'Gabi Soto', 1000, 'Curso', 3, 1)", me);
  assert.equal((await call('/api/admin/settings', {
    cookie: admin,
    body: { values: { 'certificate.signerName': 'Marta Ruiz', 'certificate.completion': 'ha finalizado el programa' } },
  })).status, 200);
  const pdf = await call('/api/certificate.pdf', { cookie });
  assert.equal(pdf.status, 200, pdf.text);
  assert.equal(pdf.data.subarray(0, 4).toString(), '%PDF');

  const settingsPage = await call('/admin/ajustes', { cookie: admin });
  assert.equal(settingsPage.status, 200);
  assert.match(settingsPage.text, /id="certificado"/);
  assert.match(settingsPage.text, /data-certificate-preview/);
  assert.match(settingsPage.text, /data-certificate-pdf/);
  assert.match(settingsPage.text, /\/api\/admin\/settings\/certificate-preview/);
  assert.match(settingsPage.text, /name="certificate\.completion"/);
  assert.match(settingsPage.text, /name="certificate\.developerName"/);
  assert.match(settingsPage.text, /name="certificate\.developerUrl"/);
  assert.match(await call('/certificado', { cookie }).then((r) => r.text), /https:\/\/github\.com\/AlexanderPM11/);

  const preview = await call('/api/admin/settings/certificate-preview', { cookie: admin });
  assert.equal(preview.status, 200);
  assert.equal(preview.type, 'application/pdf');
  assert.equal(preview.data.subarray(0, 4).toString(), '%PDF');
  assert.equal((await call('/api/admin/settings/certificate-preview')).status, 401);
  assert.equal((await call('/api/admin/settings/certificate-preview', { cookie })).status, 404);

  const issued = await call('/admin/certificados/CS-ZZZZ-0001', { cookie: admin });
  assert.equal(issued.status, 200);
  assert.match(issued.text, /data-issued-certificate-pdf/);
  assert.match(issued.text, /\/api\/admin\/content\/certificates\/CS-ZZZZ-0001\/pdf/);
  assert.match(issued.text, /Editar diseño del certificado/);
});
