// Contra el servidor compilado: registro, login, sesiones, CSRF, fuerza bruta, registro y recuperación.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { startServer } from './helpers/server.js';
import { FORGOT_MESSAGE } from '../src/server/recovery.js';

let server;
let call;
let ipSeed = 0;
const nextIp = () => `10.${(++ipSeed >> 8) & 255}.${ipSeed & 255}.${(ipSeed % 200) + 1}`;
const forwarded = (ip) => ({ 'x-forwarded-for': ip });
const password = 'clave-segura-1';

const sql = (statement, ...args) => {
  const db = new DatabaseSync(server.database);
  db.exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON');
  try {
    return db.prepare(statement).all(...args);
  } finally {
    db.close();
  }
};
const setSetting = (key, value) => sql(
  'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
  key, JSON.stringify(value),
);

async function register(email, name = 'Ana Pérez', extra = {}) {
  const response = await call('/api/auth/register', {
    body: { name, email, password, ...extra }, headers: forwarded(nextIp()),
  });
  return {
    response,
    cookie: response.cookie?.split(';')[0],
    user: response.data?.user,
  };
}
const login = (email, pass, ip = nextIp()) =>
  call('/api/auth/login', { body: { email, password: pass }, headers: forwarded(ip) });
const me = (cookie) => call('/api/me', { cookie });

before(async () => {
  server = await startServer(4550, { TRUST_PROXY: '1' });
  call = server.call;
});
after(() => server?.stop());

test('registration: server validates, stores scrypt hash, ignores client role and sets a safe cookie', async () => {
  const { response, cookie, user } = await register('ana@example.com', 'Ana Pérez', { role: 'superadmin', status: 'active' });
  assert.equal(response.status, 200, JSON.stringify(response.data));
  assert.equal(user.role, 'student');
  assert.equal(user.email, 'ana@example.com');
  assert.ok(!('password' in user));
  assert.match(response.cookie, /HttpOnly/i);
  assert.match(response.cookie, /SameSite=Lax/i);
  assert.match(response.cookie, /Secure/i);
  assert.equal((await me(cookie)).data.user.email, 'ana@example.com');
  const stored = sql('SELECT password, role FROM users WHERE email = ?', 'ana@example.com')[0];
  assert.match(stored.password, /^scrypt\$65536\$8\$1\$[0-9a-f]+\$[0-9a-f]+$/);
  assert.ok(!stored.password.includes(password));
  assert.equal(stored.role, 'student');
  assert.equal(sql("SELECT COUNT(*) AS n FROM audit WHERE action = 'auth.register'").at(0).n >= 1, true);
});

test('duplicate registration answers 409 and does not create a second account', async () => {
  const first = await register('doble@example.com');
  assert.equal(first.response.status, 200);
  const again = await register('doble@example.com');
  assert.equal(again.response.status, 409);
  assert.match(again.response.data.error, /Ya existe una cuenta/);
  assert.equal(sql('SELECT COUNT(*) AS n FROM users WHERE email = ?', 'doble@example.com')[0].n, 1);
  // Mayúsculas y espacios cuentan como el mismo correo.
  const same = await register('  DOBLE@example.com  ');
  assert.equal(same.response.status, 409);
});

test('invalid data is rejected by the backend with 400', async () => {
  const bad = [
    { name: 'Al', email: 'al@example.com', password },
    { name: 'Ana <b>', email: 'ana2@example.com', password },
    { name: 'Ana Pérez', email: 'malo', password },
    { name: 'Ana Pérez', email: 123, password },
    { name: 'Ana Pérez', email: 'sin-clave@example.com' },
    { name: 'Ana Pérez', email: 'corta@example.com', password: 'corta' },
    { name: 'Ana Pérez', email: 'comun@example.com', password: '1234567890' },
    { name: 'Ana Pérez', email: 'repetida@example.com', password: 'aaaaaaaaaaaa' },
    { name: 'Ana Pérez', email: 'nombre@example.com', password: 'clave-segura-1', extra: { password: 'x-nombre-x-123' } },
  ];
  for (const item of bad) {
    const body = { name: item.name, email: item.email, ...(item.password !== undefined ? { password: item.password } : {}), ...(item.extra ?? {}) };
    const response = await call('/api/auth/register', { body, headers: forwarded(nextIp()) });
    assert.equal(response.status, 400, JSON.stringify({ body, got: response.status, data: response.data }));
  }
  // La contraseña no puede contener el correo.
  const personal = await call('/api/auth/register', {
    body: { name: 'Ana Pérez', email: 'ana.personal@example.com', password: 'xxx-ana.personal-1' },
    headers: forwarded(nextIp()),
  });
  assert.equal(personal.status, 400);
  for (const email of ['al@example.com', 'ana2@example.com', 'malo', 'sin-clave@example.com', 'comun@example.com']) {
    assert.equal(sql('SELECT COUNT(*) AS n FROM users WHERE email = ?', email)[0].n, 0, email);
  }
});

test('login: correct, wrong password and unknown email share the same generic rejection', async () => {
  const created = await register('entrar@example.com');
  assert.equal(created.response.status, 200);
  const ok = await login('entrar@example.com', password);
  assert.equal(ok.status, 200);
  assert.match(ok.cookie, /HttpOnly/i);
  assert.match(ok.cookie, /SameSite=Lax/i);
  assert.match(ok.cookie, /Secure/i);
  assert.equal(ok.data.user.email, 'entrar@example.com');

  const wrong = await login('entrar@example.com', 'otra-clave-99');
  const unknown = await login('no-existe@example.com', password);
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.equal(wrong.data.error, unknown.data.error);
  assert.equal(wrong.data.error, 'Correo o contraseña incorrectos.');
});

test('sessions: logout revokes the token and expiry is enforced on the server', async () => {
  await register('sesiones@example.com');
  const one = await login('sesiones@example.com', password);
  const two = await login('sesiones@example.com', password);
  const cookieOne = one.cookie.split(';')[0];
  const cookieTwo = two.cookie.split(';')[0];
  assert.equal((await me(cookieOne)).data.user.email, 'sesiones@example.com');
  assert.equal((await call('/api/auth/logout', { cookie: cookieOne, body: {} })).status, 200);
  assert.equal((await me(cookieOne)).data.user, null);
  assert.equal((await me(cookieTwo)).data.user.email, 'sesiones@example.com');

  sql('UPDATE sessions SET expires_at = 1 WHERE user_id = (SELECT id FROM users WHERE email = ?)', 'sesiones@example.com');
  assert.equal((await me(cookieTwo)).data.user, null);
});

test('logout-all closes every session of the account, including the current one', async () => {
  await register('todas@example.com');
  const cookieA = (await login('todas@example.com', password)).cookie.split(';')[0];
  const cookieB = (await login('todas@example.com', password)).cookie.split(';')[0];
  const response = await call('/api/auth/logout-all', { cookie: cookieA, body: {} });
  assert.equal(response.status, 200);
  assert.match(response.cookie ?? '', /sesion=/);
  assert.equal((await me(cookieA)).data.user, null);
  assert.equal((await me(cookieB)).data.user, null);
  assert.equal(sql('SELECT COUNT(*) AS n FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = ?)', 'todas@example.com')[0].n, 0);
  const audit = sql("SELECT result FROM audit WHERE action = 'auth.logout.all'");
  assert.ok(audit.length >= 1);
});

test('password change: current password required, policy applied, other sessions closed, current kept', async () => {
  await register('cambio@example.com');
  const current = (await login('cambio@example.com', password)).cookie.split(';')[0];
  const other = (await login('cambio@example.com', password)).cookie.split(';')[0];
  const post = (body) => call('/api/auth/password', { cookie: current, body });

  assert.equal((await post({ current: 'no-es-esta-1', next: 'clave-nueva-123' })).status, 403);
  assert.equal((await post({ current: password, next: '1234567890' })).status, 400);
  assert.equal((await post({ current: password, next: password })).status, 400);
  const changed = await post({ current: password, next: 'clave-nueva-123' });
  assert.equal(changed.status, 200, JSON.stringify(changed.data));
  assert.equal((await me(current)).data.user.email, 'cambio@example.com');
  assert.equal((await me(other)).data.user, null);
  assert.equal((await login('cambio@example.com', password)).status, 401);
  assert.equal((await login('cambio@example.com', 'clave-nueva-123')).status, 200);
  assert.equal(sql("SELECT COUNT(*) AS n FROM audit WHERE action = 'auth.password.change' AND result = 'ok'")[0].n, 1);
});

test('without a session every private endpoint answers 401', async () => {
  const cases = [
    ['POST', '/api/attempts', { kind: 'quiz', target: 'fase-1/leccion-1' }],
    ['POST', '/api/attempts/inventado', { answers: [] }],
    ['POST', '/api/complete', { lesson: 'fase-1/leccion-1' }],
    ['POST', '/api/auth/password', { current: 'x', next: 'y' }],
    ['POST', '/api/auth/logout-all', {}],
    ['POST', '/api/admin/users/1/role', { role: 'superadmin' }],
    ['POST', '/api/admin/backups', {}],
    ['POST', '/api/admin/settings/security', {}],
    ['POST', '/api/admin/audit/verify', {}],
    ['POST', '/api/admin/datos/import', {}],
  ];
  for (const [method, path, body] of cases) {
    const response = await call(path, { method, body });
    assert.equal(response.status, 401, path);
  }
  assert.equal((await call('/api/progress', { method: 'DELETE', body: {} })).status, 401);
  assert.equal((await call('/api/certificate.pdf')).status, 401);
  assert.equal((await call('/api/admin/jobs/1')).status, 401);
  // Una ficha inventada tampoco vale.
  assert.equal((await call('/api/progress', { method: 'DELETE', cookie: 'sesion=inventada', body: {} })).status, 401);
  assert.equal((await call('/api/admin/jobs/1', { cookie: 'sesion=inventada' })).status, 401);
});

test('students cannot use administrative pages or API', async () => {
  const student = (await register('estudiante@example.com')).cookie;
  const id = sql("SELECT id FROM users WHERE email = 'estudiante@example.com'")[0].id;
  for (const page of ['/admin', '/admin/usuarios', '/admin/auditoria', '/admin/copias', '/admin/ajustes', '/admin/certificados', '/admin/datos']) {
    assert.equal((await call(page, { cookie: student })).status, 404, page);
  }
  const attempts = [
    ['POST', `/api/admin/users/${id}/role`, { role: 'superadmin' }],
    ['POST', `/api/admin/users/${id}/reset`, {}],
    ['DELETE', `/api/admin/users/${id}`, { body: {} }],
    ['POST', `/api/admin/users/${id}/status`, { status: 'active' }],
    ['POST', '/api/admin/settings/security', { 'access.registrationOpen': true }],
    ['POST', `/api/admin/settings`, { 'site.name': 'Hackeado' }],
    ['POST', '/api/admin/content/courses', { title: 'x' }],
    ['POST', '/api/admin/backups', {}],
    ['POST', '/api/admin/datos/import', {}],
    ['GET', '/api/admin/datos/export', undefined],
    ['POST', '/api/admin/audit/verify', {}],
  ];
  for (const [method, path, body] of attempts) {
    const response = await call(path, { method, cookie: student, body });
    assert.equal(response.status, 404, `${method} ${path}`);
  }
  assert.equal((await call('/api/admin/jobs/1', { cookie: student })).status, 404);
  assert.equal(sql('SELECT role FROM users WHERE id = ?', id)[0].role, 'student');
  // El student sigue sin acceso a su propia escalada aunque use un id inventado.
  assert.equal((await call('/api/admin/users/999/role', { cookie: student, body: { role: 'admin' } })).status, 404);
});

test('CSRF: a foreign Origin/Referer or Sec-Fetch-Site is refused; same-site JSON passes', async () => {
  const post = (headers) => call('/api/auth/logout', { body: {}, headers });
  assert.equal((await post({ origin: 'https://evil.example' })).status, 403);
  assert.equal((await post({ origin: 'https://EVIL.example' })).data.error, 'Petición de otro origen.');
  assert.equal((await post({ origin: 'null' })).status, 403);
  assert.equal((await post({ origin: 'http://localhost:4550' })).status, 200);
  assert.equal((await post({ origin: 'https://curso.example.com' })).status, 200);
  assert.equal((await post({ referer: 'https://evil.example/robo' })).status, 403);
  assert.equal((await post({ referer: 'https://curso.example.com/cuenta' })).status, 200);
  assert.equal((await post({ 'sec-fetch-site': 'cross-site', origin: 'https://curso.example.com' })).status, 403);
  assert.equal((await post({ 'sec-fetch-site': 'same-origin', origin: 'https://evil.example' })).status, 200);
  // Sin cabeceras de navegador, el cuerpo JSON obligatorio es la defensa.
  assert.equal((await post({})).status, 200);
  // Astro ya corta los formularios de otro origen; aquí se prueba que la API tampoco acepta texto plano.
  assert.equal((await call('/api/auth/logout', { body: {}, headers: { 'content-type': 'text/plain' } })).status, 415);
});

test('brute force: 10 failures lock an account even from different IPs, without revealing if it exists', async () => {
  await register('victima@example.com');
  await register('suspendida@example.com');
  sql("UPDATE users SET status = 'suspended' WHERE email = 'suspendida@example.com'");
  for (let i = 0; i < 10; i++) {
    const response = await login('victima@example.com', 'clave-mala-123');
    assert.equal(response.status, 401, `fallo ${i + 1}`);
  }
  const blocked = await login('victima@example.com', password);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.data.error, 'Demasiados intentos. Espera unos minutos.');
  // Un correo que no existe se bloquea igual y con la misma respuesta.
  for (let i = 0; i < 10; i++) {
    assert.equal((await login('nadie@example.com', 'clave-mala-123')).status, 401);
  }
  const unknownBlocked = await login('nadie@example.com', 'clave-mala-123');
  assert.equal(unknownBlocked.status, 429);
  assert.deepEqual(unknownBlocked.data, blocked.data);
  // La cuenta desactivada tampoco da una pista: primero se bloquea a los 10 fallos.
  for (let i = 0; i < 10; i++) assert.equal((await login('suspendida@example.com', 'clave-mala-123')).status, 401);
  assert.equal((await login('suspendida@example.com', password)).status, 429);
  const locks = sql("SELECT detail FROM audit WHERE action = 'auth.lockout'");
  assert.ok(locks.length >= 2);
  assert.ok(locks.every((row) => !row.detail.includes('victima') && !row.detail.includes('nadie')), 'la auditoría del bloqueo no guarda el correo');
});

test('brute force: a success clears the account failures; the per-IP limit still applies to everyone', async () => {
  const { cookie } = await register('limpia@example.com');
  assert.ok(cookie);
  for (let i = 0; i < 9; i++) assert.equal((await login('limpia@example.com', 'clave-mala-123')).status, 401);
  assert.equal((await login('limpia@example.com', password)).status, 200);
  for (let i = 0; i < 9; i++) assert.equal((await login('limpia@example.com', 'clave-mala-123')).status, 401);
  assert.equal((await login('limpia@example.com', password)).status, 200, 'los fallos anteriores no cuentan tras acertar');

  setSetting('access.loginAttempts', 5);
  try {
    const ip = '203.0.113.50';
    for (let i = 0; i < 5; i++) {
      const response = await login(`otro-${i}@example.com`, 'clave-mala-123', ip);
      assert.equal(response.status, 401, `intento ${i + 1}`);
    }
    const blocked = await login('limpia@example.com', password, ip);
    assert.equal(blocked.status, 429);
    assert.equal(blocked.data.error, 'Demasiados intentos. Espera unos minutos.');
    assert.ok(sql("SELECT COUNT(*) AS n FROM audit WHERE action = 'auth.lockout' AND detail LIKE '%\"scope\":\"ip\"%'")[0].n >= 1);
    // Otra IP sigue pudiendo entrar con la contraseña correcta.
    assert.equal((await login('limpia@example.com', password, '203.0.113.51')).status, 200);
  } finally {
    setSetting('access.loginAttempts', 20);
  }
});

test('the audit records the real client IP behind the trusted proxy, not the spoofed one', async () => {
  const { response } = await register('admin-ip@example.com', 'Admin IP');
  assert.equal(response.status, 200);
  sql("UPDATE users SET role = 'admin' WHERE email = 'admin-ip@example.com'");
  const attempt = await login('admin-ip@example.com', 'mala-clave-123', '6.6.6.6, 5.5.5.5');
  assert.equal(attempt.status, 401);
  const entry = sql("SELECT ip FROM audit WHERE action = 'auth.login' AND result = 'denied' AND actor_email = 'admin-ip@example.com' ORDER BY id DESC LIMIT 1")[0];
  assert.equal(entry.ip, '5.5.5.5');
  assert.ok(!sql("SELECT ip FROM audit WHERE action = 'auth.login'").some((row) => row.ip === '6.6.6.6'));
});

test('registration limit is per real IP and ignores spoofed left entries; the honeypot creates nothing', async () => {
  const limited = await startServer(4551, { TRUST_PROXY: '1', REGISTER_LIMIT_PER_HOUR: '5' });
  try {
    const body = (n) => ({ name: 'Ana Pérez', email: `tope-${n}@example.com`, password });
    for (let i = 0; i < 5; i++) {
      // La IP de la izquierda la inventa el cliente; la de la derecha es la que ve el proxy.
      const response = await limited.call('/api/auth/register', { body: body(i), headers: { 'x-forwarded-for': `10.0.0.${i}, 7.7.7.7` } });
      assert.equal(response.status, 200, `registro ${i + 1}: ${JSON.stringify(response.data)}`);
    }
    const sixth = await limited.call('/api/auth/register', { body: body(5), headers: { 'x-forwarded-for': '1.2.3.4, 7.7.7.7' } });
    assert.equal(sixth.status, 429);
    const otherIp = await limited.call('/api/auth/register', { body: body(6), headers: { 'x-forwarded-for': '9.9.9.9, 8.8.8.8' } });
    assert.equal(otherIp.status, 200);
  } finally {
    await limited.stop();
  }

  // Honeypot: un bot que rellena "website" recibe un 200 normal, pero no se crea ninguna cuenta.
  const trap = await register('trampa@example.com', 'Ana Pérez', { website: 'https://spam.example' });
  assert.equal(trap.response.status, 200);
  assert.equal(sql('SELECT COUNT(*) AS n FROM users WHERE email = ?', 'trampa@example.com')[0].n, 0);
  assert.equal((await login('trampa@example.com', password)).status, 401);
});

test('forgot password: same 200 answer for existing, unknown and suspended accounts; rate limited', async () => {
  await register('existe@example.com');
  sql("UPDATE users SET status = 'suspended' WHERE email = 'existe@example.com'");
  const suspendida = await register('olvido-suspendida@example.com');
  await register('olvido-activa@example.com');
  assert.equal(suspendida.response.status, 200);
  sql("UPDATE users SET status = 'suspended' WHERE email = 'olvido-suspendida@example.com'");

  const answers = [];
  for (const email of ['olvido-activa@example.com', 'olvido-suspendida@example.com', 'nadie-olvido@example.com', 'existe@example.com']) {
    const response = await call('/api/olvide', { body: { email }, headers: forwarded(nextIp()) });
    answers.push({ status: response.status, data: response.data });
  }
  for (const answer of answers) {
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.data, { message: FORGOT_MESSAGE });
  }
  // Límite por correo: neutral (sigue respondiendo 200 y lo mismo).
  for (let i = 0; i < 4; i++) {
    const response = await call('/api/olvide', { body: { email: 'olvido-activa@example.com' }, headers: forwarded(nextIp()) });
    assert.deepEqual({ status: response.status, data: response.data }, { status: 200, data: { message: FORGOT_MESSAGE } });
  }
  // Límite por IP: sí corta con 429.
  const ip = '198.51.100.7';
  for (let i = 0; i < 5; i++) {
    const response = await call('/api/olvide', { body: { email: `nadie-${i}@example.com` }, headers: forwarded(ip) });
    assert.equal(response.status, 200);
  }
  const blocked = await call('/api/olvide', { body: { email: 'nadie-mas@example.com' }, headers: forwarded(ip) });
  assert.equal(blocked.status, 429);
  // Sin correo configurado no se crean enlaces ni se envía nada.
  assert.equal(sql('SELECT COUNT(*) AS n FROM password_resets')[0].n, 0);

  // Interfaz: páginas de recuperación y enlace desde la cuenta.
  const page = await call('/olvide');
  assert.equal(page.status, 200);
  assert.match(page.text, /data-forgot-form/);
  assert.match(page.text, /Recuperar contraseña/);
  const account = await call('/cuenta');
  assert.match(account.text, /href="\/olvide"/);
  assert.equal((await call('/restablecer')).status, 200);
});
