// Contra el servidor compilado: intenta saltarse las reglas llamando a la API directamente.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LESSONS, PHASES } from '../src/data/course.js';
import bank from '../src/server/bank/index.js';

const PORT = 4499;
const base = `http://localhost:${PORT}`;
const root = fileURLToPath(new URL('../', import.meta.url));
const folder = mkdtempSync(join(tmpdir(), 'curso-api-'));
let server;

before(async () => {
  server = spawn(process.execPath, ['dist/server/entry.mjs'], {
    cwd: root,
    env: { ...process.env, PORT: String(PORT), HOST: 'localhost', DATABASE_PATH: join(folder, 'test.db'), QUIZ_COOLDOWN_SECONDS: '0', PUBLIC_URL: 'https://curso.example.com' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 100; i++) {
    try { await fetch(`${base}/api/me`); return; } catch { await new Promise((ok) => setTimeout(ok, 100)); }
  }
  throw new Error('el servidor no arrancó (¿npm run build?)');
});

after(async () => {
  const closed = new Promise((ok) => server.once('exit', ok));
  server.kill();
  await closed;
  rmSync(folder, { recursive: true, force: true });
});

const call = async (path, { body, cookie, method = body ? 'POST' : 'GET', headers = {} } = {}) => {
  const response = await fetch(base + path, {
    method,
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
    body: typeof body === 'string' ? body : body && JSON.stringify(body),
  });
  const type = response.headers.get('content-type') ?? '';
  const data = type.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
  return { status: response.status, data, type, cookie: response.headers.get('set-cookie') };
};

// El "estudiante que sabe": encuentra cada pregunta en el banco y responde con lo que ve.
const everyItem = Object.values(bank).flatMap((p) => [...p.exam, ...Object.values(p.lessons).flatMap((l) => [...l.questions, l.exercise])]);
function answerFor(shown) {
  const item = everyItem.find((i) => (i.q ?? i.prompt) === shown.q && i.scenario === shown.scenario && i.code === shown.code
    && (i.options ?? i.reasons ?? i.lines ?? []).every((t) => (shown.options ?? shown.reasons ?? shown.lines).includes(t)));
  assert.ok(item, shown.q);
  if (item.type === 'output') return item.answer;
  if (item.type === 'order') return item.lines.map((line) => shown.lines.indexOf(line));
  if (item.type === 'truefalse') return { value: item.answer, reason: shown.reasons.indexOf(item.reasons[item.reason]) };
  if (item.type === 'multi') return item.answers.map((a) => shown.options.indexOf(item.options[a]));
  return shown.options.indexOf(item.options[item.answer]);
}

async function pass(cookie, kind, target) {
  const attempt = await call('/api/attempts', { cookie, body: { kind, target } });
  assert.equal(attempt.status, 200, JSON.stringify(attempt.data));
  const result = await call(`/api/attempts/${attempt.data.attemptId}`, { cookie, body: { answers: attempt.data.questions.map(answerFor) } });
  assert.equal(result.data.passed, true, `${kind} ${target}: ${JSON.stringify(result.data.results)}`);
}

async function signUp(email) {
  const response = await call('/api/auth/register', { body: { name: 'José Núñez', email, password: 'clave-segura-1' } });
  assert.equal(response.status, 200, JSON.stringify(response.data));
  assert.match(response.cookie, /HttpOnly/i);
  assert.match(response.cookie, /SameSite=Lax/i);
  assert.match(response.cookie, /Secure/i);
  return response.cookie.split(';')[0];
}

test('without a session nothing can be attempted, completed or downloaded', async () => {
  for (const [path, body] of [['/api/attempts', { kind: 'quiz', target: 'fase-1/leccion-1' }], ['/api/complete', { lesson: 'fase-1/leccion-1' }]]) {
    assert.equal((await call(path, { body })).status, 401);
    assert.equal((await call(path, { body, cookie: 'sesion=inventada' })).status, 401);
  }
  assert.equal((await call('/api/certificate.pdf')).status, 401);
});

test('direct calls cannot skip requirements', async () => {
  const cookie = await signUp('directo@example.com');
  const direct = await call('/api/complete', { cookie, body: { lesson: 'fase-1/leccion-1', passed: true, score: 100 } });
  assert.deepEqual([direct.status, direct.data.missing], [409, ['quiz', 'exercise']]);
  assert.equal((await call('/api/attempts', { cookie, body: { kind: 'exam', target: '1' } })).status, 403);
  assert.equal((await call('/api/certificate.pdf', { cookie })).status, 403);
  const me = await call('/api/me', { cookie });
  assert.deepEqual(me.data.progress.lessons, []);
});

test('an oversized body is refused without reading it', async () => {
  const response = await call('/api/auth/login', { body: JSON.stringify({ email: 'x'.repeat(100_000) }) });
  assert.equal(response.status, 413);
});

test('cross-site and non-JSON requests are refused', async () => {
  const cookie = await signUp('origen@example.com');
  const body = JSON.stringify({ lesson: 'fase-1/leccion-1' });
  assert.equal((await call('/api/complete', { cookie, body, headers: { 'content-type': 'text/plain' } })).status, 415);
  assert.equal((await call('/api/complete', { cookie, body, headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
});

test('a full course ends with a verifiable PDF certificate', async () => {
  const cookie = await signUp('completo@example.com');
  for (const lesson of LESSONS) {
    await pass(cookie, 'quiz', lesson.id);
    await pass(cookie, 'exercise', lesson.id);
    assert.equal((await call('/api/complete', { cookie, body: { lesson: lesson.id } })).status, 200);
  }
  for (const phase of PHASES) await pass(cookie, 'exam', String(phase.number));
  const { data } = await call('/api/me', { cookie });
  const { code } = data.progress.certificate;
  const pdf = await call('/api/certificate.pdf?descargar', { cookie });
  assert.equal(pdf.status, 200);
  assert.equal(pdf.type, 'application/pdf');
  assert.equal(pdf.data.subarray(0, 5).toString(), '%PDF-');
  const page = await call(`/verificar/${code}`);
  assert.equal(page.status, 200);
  assert.ok(page.data.toString().includes('José Núñez'));
  assert.equal((await call('/verificar/CS-0000-0000-0000')).status, 404);
});

test('nothing sent to the browser contains answers or explanations', () => {
  const client = join(root, 'dist/client');
  const text = readdirSync(client, { recursive: true })
    .filter((f) => /\.(js|html|json|css)$/.test(f) && !f.startsWith('playground'))
    .map((f) => readFileSync(join(client, f), 'utf8')).join('\n');
  const leaked = everyItem.filter((item) => item.why && text.includes(item.why));
  assert.equal(leaked.length, 0, leaked[0]?.why);
});
