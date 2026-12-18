// Reglas del servidor: cuentas, intentos, requisitos y certificado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHASES, LESSONS, COURSE, MODULES } from './helpers/seed.js';
import { openDatabase } from '../src/server/db.js';
import { createService } from '../src/server/service.js';
import { seedContent } from '../src/server/content.js';

const choice = (n) => ({ type: 'choice', q: `elige ${n}`, options: ['bien', 'm1', 'm2', 'm3'], answer: 0, why: 'porque' });
const questions = [
  choice(1), choice(2), choice(3),
  { type: 'case', scenario: 'caso', q: 'qué haces', options: ['bien', 'm1', 'm2', 'm3'], answer: 0, why: 'porque' },
  { type: 'multi', q: 'marca', options: ['bien', 'bien2', 'm1', 'm2'], answers: [0, 1], why: 'porque' },
  { type: 'truefalse', q: 'afirmo', answer: false, reasons: ['bien', 'm1', 'm2'], reason: 0, why: 'porque' },
];
const exercise = { type: 'order', prompt: 'ordena', lines: ['p1', 'p2', 'p3', 'p4'], why: 'porque' };
// El temario real con preguntas inventadas y fáciles de resolver.
const seed = {
  course: COURSE,
  modules: MODULES.map((m) => ({
    ...m,
    lessons: m.lessons.map((l) => ({ ...l, quiz: questions, exercise })),
    exam: Array.from({ length: 16 }, (_, i) => choice(i)),
  })),
};

// Respuestas correctas o erróneas a partir de lo que ve el estudiante.
const solve = (served, right = true) => served.map((item) => {
  if (item.type === 'order') {
    const order = ['p1', 'p2', 'p3', 'p4'].map((line) => item.lines.indexOf(line));
    return right ? order : order.reverse();
  }
  if (item.type === 'truefalse') return { value: !right, reason: item.reasons.indexOf(right ? 'bien' : 'm1') };
  if (item.type === 'multi') return right ? [item.options.indexOf('bien'), item.options.indexOf('bien2')] : [item.options.indexOf('bien')];
  return item.options.indexOf(right ? 'bien' : 'm1');
});

let clock = 1_000_000;
const setup = (options = {}) => {
  const db = openDatabase(':memory:');
  seedContent(db, seed);
  return createService(db, { now: () => clock, cooldownMs: 0, ...options });
};
const account = (service, email = 'ana@example.com') => service.register({ name: 'Ana Pérez', email, password: 'clave-segura-1' });
const pass = (service, user, kind, target) => {
  const attempt = service.startAttempt(user, kind, target);
  return service.submit(user, attempt.attemptId, solve(attempt.questions));
};
const finishLesson = (service, user, id) => {
  pass(service, user, 'quiz', id);
  pass(service, user, 'exercise', id);
  service.completeLesson(user, id);
};
const rejects = (action, status) => assert.throws(action, (error) => error.status === status);

test('accounts: password is hashed, login works, bad input is refused', () => {
  const service = setup();
  const { user, token } = account(service);
  assert.equal(service.userByToken(token).id, user.id);
  assert.ok(!JSON.stringify(user).includes('clave'));
  assert.ok(service.login({ email: 'ANA@example.com', password: 'clave-segura-1' }).token);
  rejects(() => service.login({ email: 'ana@example.com', password: 'otra-clave-99' }), 401);
  rejects(() => account(service), 409);
  rejects(() => service.register({ name: 'B', email: 'malo', password: 'clave-segura-1' }), 400);
  rejects(() => service.register({ name: 'Bea', email: 'b@example.com', password: 'corta' }), 400);
  service.logout(token);
  assert.equal(service.userByToken(token), null);
});

test('non-text input is refused, never a crash', () => {
  const service = setup();
  const odd = { toString: 1 };
  rejects(() => service.login({ email: odd, password: 'x' }), 401);
  rejects(() => service.register({ name: odd, email: 'a@b.co', password: 'clave-segura-1' }), 400);
  rejects(() => service.register({ name: 'Ana', email: odd, password: 'clave-segura-1' }), 400);
});

test('served questions never contain the answers', () => {
  const service = setup();
  const { user } = account(service);
  for (const [kind, size] of [['quiz', 5], ['exercise', 1]]) {
    const served = service.startAttempt(user.id, kind, 'fase-1/leccion-1').questions;
    assert.equal(served.length, size);
    for (const item of served) {
      for (const key of ['answer', 'answers', 'reason', 'why', 'alternatives']) assert.ok(!(key in item), key);
    }
  }
});

test('a lesson cannot be completed while something is pending', () => {
  const service = setup();
  const { user } = account(service);
  const id = 'fase-1/leccion-1';
  assert.throws(() => service.completeLesson(user.id, id), (e) => e.status === 409 && e.data.missing.length === 2);
  pass(service, user.id, 'quiz', id);
  assert.throws(() => service.completeLesson(user.id, id), (e) => e.data.missing.join() === 'exercise');
  pass(service, user.id, 'exercise', id);
  service.completeLesson(user.id, id);
  assert.deepEqual(service.progress(user.id).lessons, [id]);
});

test('4 of 5 passes, 3 of 5 does not, and a failed try hides the explanations', () => {
  const service = setup();
  const { user } = account(service);
  const run = (wrong) => {
    const attempt = service.startAttempt(user.id, 'quiz', 'fase-1/leccion-2');
    const right = solve(attempt.questions);
    const bad = solve(attempt.questions, false);
    return service.submit(user.id, attempt.attemptId, right.map((a, i) => (i < wrong ? bad[i] : a)));
  };
  const failed = run(2);
  assert.deepEqual([failed.score, failed.passed], [60, false]);
  // Sin detalle por pregunta: si no, se aprobaría descartando opciones.
  assert.ok(!('results' in failed));
  const passed = run(1);
  assert.deepEqual([passed.score, passed.passed], [80, true]);
  assert.ok(passed.results.every((r) => r.why));
});

test('attempts cannot be reused, forged or submitted by another account', () => {
  const service = setup();
  const ana = account(service).user;
  const bob = account(service, 'bob@example.com').user;
  const attempt = service.startAttempt(ana.id, 'quiz', 'fase-1/leccion-1');
  rejects(() => service.submit(bob.id, attempt.attemptId, solve(attempt.questions)), 404);
  rejects(() => service.submit(ana.id, 'inventado', []), 404);
  service.submit(ana.id, attempt.attemptId, solve(attempt.questions, false));
  rejects(() => service.submit(ana.id, attempt.attemptId, solve(attempt.questions)), 409);
  rejects(() => service.startAttempt(ana.id, 'quiz', 'fase-9/leccion-1'), 404);
  rejects(() => service.startAttempt(ana.id, 'otro', 'fase-1/leccion-1'), 404);
  rejects(() => service.completeLesson(ana.id, '__proto__'), 404);
});

test('a failed try imposes a wait before the next one', () => {
  const service = setup({ cooldownMs: 30_000 });
  const { user } = account(service);
  const attempt = service.startAttempt(user.id, 'quiz', 'fase-1/leccion-1');
  const spare = service.startAttempt(user.id, 'quiz', 'fase-1/leccion-1');
  // Al empezar otro, el anterior se anula: no se pueden acumular intentos abiertos.
  rejects(() => service.submit(user.id, attempt.attemptId, solve(attempt.questions)), 404);
  service.submit(user.id, spare.attemptId, solve(spare.questions, false));
  rejects(() => service.startAttempt(user.id, 'quiz', 'fase-1/leccion-1'), 429);
  // Reiniciar el progreso no sirve para saltarse la espera.
  service.reset(user.id);
  rejects(() => service.startAttempt(user.id, 'quiz', 'fase-1/leccion-1'), 429);
  clock += 31_000;
  assert.ok(service.startAttempt(user.id, 'quiz', 'fase-1/leccion-1'));
});

test('the exam is locked until every lesson of the phase is complete', () => {
  const service = setup();
  const { user } = account(service);
  const key = PHASES[0].examKey;
  rejects(() => service.startAttempt(user.id, 'exam', key), 403);
  for (const lesson of PHASES[0].lessons.slice(1)) finishLesson(service, user.id, lesson.id);
  rejects(() => service.startAttempt(user.id, 'exam', key), 403);
  finishLesson(service, user.id, PHASES[0].lessons[0].id);
  assert.equal(service.startAttempt(user.id, 'exam', key).questions.length, 10);
});

test('the certificate appears only when everything is approved, and can be verified', () => {
  const service = setup();
  const { user } = account(service);
  for (const lesson of LESSONS) finishLesson(service, user.id, lesson.id);
  for (const phase of PHASES.slice(0, -1)) pass(service, user.id, 'exam', phase.examKey);
  assert.equal(service.progress(user.id).certificate, null);
  pass(service, user.id, 'exam', PHASES.at(-1).examKey);
  const { certificate } = service.progress(user.id);
  assert.match(certificate.code, /^CS-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  assert.equal(certificate.name, 'Ana Pérez');
  assert.equal(service.verify(certificate.code.toLowerCase()).name, 'Ana Pérez');
  assert.equal(service.verify('CS-0000-0000-0000'), null);
  // Repetir un examen con una nota menor conserva la mejor nota y el certificado.
  const lastKey = PHASES.at(-1).examKey;
  const retake = service.startAttempt(user.id, 'exam', lastKey);
  const worse = service.submit(user.id, retake.attemptId, solve(retake.questions, false));
  assert.equal(worse.passed, false);
  assert.equal(service.progress(user.id).exams[lastKey], 100);
  assert.equal(service.progress(user.id).certificate.code, certificate.code);
  service.reset(user.id);
  assert.equal(service.progress(user.id).certificate, null);
  assert.equal(service.verify(certificate.code), null);
});
