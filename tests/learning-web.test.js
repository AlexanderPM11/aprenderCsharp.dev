// Experiencia de aprendizaje contra el servidor compilado: labs, competencias, repaso y retos.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers/server.js';

let server;
let call;
let student;
before(async () => {
  server = await startServer(4570);
  call = server.call;
  const response = await call('/api/auth/register', { body: { name: 'Ana Pérez', email: 'learning@example.com', password: 'clave-segura-1' } });
  assert.equal(response.status, 200, JSON.stringify(response.data));
  student = response.cookie.split(';')[0];
});
after(() => server?.stop());

test('lessons show the guided lab and pages for competencies, review and challenges exist', async () => {
  const lesson = await call('/fase-1/leccion-1');
  assert.equal(lesson.status, 200);
  assert.match(lesson.text, /Laboratorio práctico/);
  assert.match(lesson.text, /Pistas progresivas/);
  assert.match(lesson.text, /data-lab-next-hint/);
  assert.match(lesson.text, /id="practica"/);
  const lessonWithChallenge = await call('/fase-2/leccion-3');
  assert.match(lessonWithChallenge.text, /\/retos\/tiene-duplicados/);
  const guest = await call('/competencias');
  assert.equal(guest.status, 200);
  assert.match(guest.text, /Inicia sesión/);
  const map = await call('/competencias', { cookie: student });
  assert.equal(map.status, 200);
  for (const expected of ['Mapa de competencias', 'Fundamentos de C#', 'POO y diseño de clases', 'ASP.NET Core', 'Recomendaciones personalizadas', 'Sin actividad']) {
    assert.ok(map.text.includes(expected), expected);
  }
  assert.equal((await call('/repaso')).status, 200);
  assert.match((await call('/repaso', { cookie: student })).text, /Repaso general de todo el curso/);
  const list = await call('/retos');
  assert.equal(list.status, 200);
  assert.match(list.text, /Retos de programación/);
  assert.match(list.text, /Detectar números repetidos/);
  const detail = await call('/retos/tiene-duplicados');
  assert.equal(detail.status, 200);
  assert.match(detail.text, /Tu solución en C\#/);
  assert.match(detail.text, /data-challenge-check/);
  assert.match(detail.text, /data-asset-version="v\d+\.\d+"/);
  assert.match(detail.text, /Pasos guiados/);
  assert.match(detail.text, /Pistas progresivas/);
  // Las pruebas ocultas no están en el HTML de la página.
  assert.ok(!detail.text.includes('Arreglo vacío no tiene duplicados'));
  assert.ok(!detail.text.includes('Retos.TieneDuplicados(Array.Empty<int>())'));
  assert.match((await call('/', { cookie: student })).text, /\/retos/);
  const progress = await call('/progreso', { cookie: student });
  assert.match(progress.text, /\/competencias/);
  assert.match(progress.text, /\/repaso/);
  assert.match(progress.text, /\/retos/);
  assert.equal((await call('/retos/no-existe')).status, 404);
});

test('challenge check requires login and returns the hidden tests only to an authenticated user', async () => {
  const body = { code: 'public static class Retos { public static bool TieneDuplicados(int[] numeros) => false; }' };
  assert.equal((await call('/api/challenges/tiene-duplicados/check', { body })).status, 401);
  assert.equal((await call('/api/challenges/no-existe/check', { cookie: student, body })).status, 404);
  const checked = await call('/api/challenges/tiene-duplicados/check', { cookie: student, body });
  assert.equal(checked.status, 200, JSON.stringify(checked.data));
  assert.ok(checked.data.code.includes('__TEST__|OK|'));
  assert.ok(checked.data.code.includes('Retos.TieneDuplicados'));
  assert.ok(checked.data.code.includes('Detecta un número repetido'));
  assert.equal(checked.data.testCount, 5);
  assert.equal((await call('/api/challenges/tiene-duplicados/check', { cookie: student, body: { code: '' } })).status, 400);
});

test('recovery review uses the existing assessment API, shows explanations and leaves progress unchanged', async () => {
  const progressBefore = (await call('/api/me', { cookie: student })).data.progress;
  const attempt = await call('/api/attempts', { cookie: student, body: { kind: 'review', target: 'fase-4' } });
  assert.equal(attempt.status, 200, JSON.stringify(attempt.data));
  assert.equal(attempt.data.questions.length, 5);
  const answers = attempt.data.questions.map((item) => {
    if (item.type === 'multi' || item.type === 'order') return [];
    if (item.type === 'truefalse') return { value: null, reason: -1 };
    if (item.type === 'output' || item.type === 'problem' || item.type === 'code') return '__incorrecto__';
    return -1;
  });
  const result = await call(`/api/attempts/${attempt.data.attemptId}`, { cookie: student, body: { answers } });
  assert.equal(result.status, 200, JSON.stringify(result.data));
  assert.equal(result.data.results.length, 5);
  assert.ok(result.data.results.every((item) => item.why));
  assert.deepEqual((await call('/api/me', { cookie: student })).data.progress, progressBefore);
  assert.equal((await call('/api/attempts', { cookie: student, body: { kind: 'review', target: 'no-existe' } })).status, 404);
});
