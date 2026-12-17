// Contra el servidor compilado: intenta saltarse las reglas llamando a la API directamente.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LESSONS, PHASES, bank } from './helpers/seed.js';
import { startServer, root } from './helpers/server.js';

let server;
let call;
before(async () => {
  server = await startServer(4499);
  call = server.call;
});
after(() => server?.stop());

// El "estudiante que sabe": encuentra cada pregunta en el banco y responde con lo que ve.
const everyItem = Object.values(bank).flatMap((p) => [...p.exam, ...Object.values(p.lessons).flatMap((l) => [...l.questions, l.exercise])]);
function answerFor(shown) {
  const item = everyItem.find((i) => (i.q ?? i.prompt) === shown.q && i.scenario === shown.scenario && i.code === shown.code
    && (i.options ?? i.reasons ?? i.lines ?? []).every((t) => (shown.options ?? shown.reasons ?? shown.lines).includes(t)));
  assert.ok(item, shown.q);
  if (item.type === 'output' || item.type === 'problem' || item.type === 'code') return item.answer;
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
  for (const phase of PHASES) await pass(cookie, 'exam', phase.examKey);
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

test('nothing sent to the browser contains answers or explanations', async () => {
  const pages = ['/', '/progreso', '/certificado', ...LESSONS.map((l) => l.path), ...PHASES.map((p) => p.examPath)];
  let served = '';
  for (const page of pages) served += (await call(page)).text;
  const client = join(root, 'dist/client');
  const text = readdirSync(client, { recursive: true })
    .filter((f) => /\.(js|html|json|css)$/.test(f) && !f.startsWith('playground'))
    .map((f) => readFileSync(join(client, f), 'utf8')).join('\n') + served;
  const leaked = everyItem.filter((item) => item.why && text.includes(item.why));
  assert.equal(leaked.length, 0, leaked[0]?.why);
});
