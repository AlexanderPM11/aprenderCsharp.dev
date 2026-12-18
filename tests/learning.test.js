// Mapa de competencias, recomendaciones, laboratorios guiados, repaso y retos de programación.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../src/server/db.js';
import { createContent, seedContent } from '../src/server/content.js';
import { createService } from '../src/server/service.js';
import { competencyMap, lessonLab } from '../src/server/learning.js';
import { CHALLENGES, buildChallengeCode, getChallenge, publicChallenge } from '../src/server/challenges.js';
import { MODULES } from './helpers/seed.js';

const setup = () => {
  const db = openDatabase(':memory:');
  seedContent(db);
  const content = createContent(db);
  const service = createService(db, { content, cooldownMs: 0 });
  const user = service.register({ name: 'Ana Pérez', email: 'ana@example.com', password: 'clave-segura-1' }).user.id;
  return { db, content, service, user };
};

test('competency map computes mastery from real progress and gives personalized recommendations', () => {
  const { db, service, user } = setup();
  const empty = competencyMap(db, createContent(db), user);
  assert.equal(empty.competencies.length, 9);
  assert.ok(empty.competencies.every((item) => item.mastery === 0 && item.status.code === 'sin_datos'));
  assert.ok(empty.recommendations.some((item) => item.kind === 'inicio'));
  assert.deepEqual(empty.summary, { mastered: 0, developing: 0, reinforce: 0, noData: 9 });

  // Actividad real en una lección de fundamentos: quiz 100, ejercicio 100 y completada.
  const at = Date.now();
  const insert = (sql, ...args) => db.prepare(sql).run(...args);
  insert("INSERT INTO attempts VALUES ('a1', ?, 'quiz', 'fase-1/leccion-1', '[]', ?, ?, 100, 1)", user, at, at);
  insert("INSERT INTO attempts VALUES ('a2', ?, 'exercise', 'fase-1/leccion-1', '[]', ?, ?, 100, 1)", user, at, at);
  insert('INSERT INTO completions VALUES (?, ?, ?)', user, 'fase-1/leccion-1', at);
  // Dos fallos en la evaluación de otra lección para disparar una recomendación por error frecuente.
  insert("INSERT INTO attempts VALUES ('a3', ?, 'quiz', 'fase-1/leccion-2', '[]', ?, ?, 20, 0)", user, at, at);
  insert("INSERT INTO attempts VALUES ('a4', ?, 'quiz', 'fase-1/leccion-2', '[]', ?, ?, 40, 0)", user, at, at);

  const map = competencyMap(db, createContent(db), user);
  const fundamentals = map.competencies.find((item) => item.id === 'fundamentos-csharp');
  // Lección 1: 400 puntos ponderados. Fallos de lección 2: mejor intento 40 * peso 2 = 80.
  // Total: 480 / 40 de peso = 12%.
  assert.equal(fundamentals.mastery, 12);
  assert.equal(fundamentals.status.code, 'reforzar');
  assert.equal(map.competencies.find((item) => item.id === 'poo').mastery, 0);
  assert.ok(map.recommendations.some((item) => item.kind === 'error-frecuente' && item.failed === 2));
  assert.ok(map.recommendations.some((item) => item.kind === 'competencia' && item.competencyId === 'fundamentos-csharp'));
  assert.equal(service.progress(user).lessons.length, 1);
});

test('guided labs provide steps and progressive hints without revealing the exercise answer', () => {
  for (const module of MODULES.slice(0, 4)) {
    for (const raw of module.lessons) {
      const lesson = { ...raw, key: raw.key };
      const lab = lessonLab(lesson, raw.exercise);
      assert.equal(lab.steps.length, 3);
      assert.equal(lab.hints.length, 3);
      assert.ok(lab.hints.every((hint) => hint.startsWith('Pista ')));
      for (const hint of lab.hints) {
        assert.ok(!hint.includes(raw.exercise.answer), `${raw.key}: la pista no debe revelar la respuesta`);
        assert.ok(!hint.includes(raw.exercise.why), `${raw.key}: la pista no debe revelar la explicación`);
      }
    }
  }
});

test('recovery review mixes previous questions, explains answers and does not change progress', () => {
  const { db, content, service, user } = setup();
  const before = service.progress(user);
  const attempt = service.startAttempt(user, 'review', 'fase-4');
  assert.equal(attempt.questions.length, 5);
  // Las preguntas de repaso deben venir de fases anteriores (1–3), nunca de la fase 4.
  const quizKeys = new Set(['fase-1', 'fase-2', 'fase-3']);
  const fingerprint = (item) => `${item.q}|${item.code ?? ''}|${[...(item.options ?? item.reasons ?? item.lines ?? [])].sort().join('|')}`;
  const allEarlier = new Set();
  for (const module of content.publishedTree().flatMap((course) => course.modules).filter((module) => quizKeys.has(module.slug))) {
    for (const lesson of module.lessons) {
      for (const item of content.publishedQuestions(lesson.id, 'quiz') ?? []) allEarlier.add(fingerprint(item));
    }
  }
  for (const shown of attempt.questions) {
    assert.ok(allEarlier.has(fingerprint(shown)), `La pregunta de repaso debe ser anterior: ${shown.q}`);
  }
  const wrong = attempt.questions.map((item) => {
    if (item.type === 'multi' || item.type === 'order') return [];
    if (item.type === 'truefalse') return { value: null, reason: -1 };
    if (item.type === 'output' || item.type === 'problem' || item.type === 'code') return '__respuesta_incorrecta__';
    return -1;
  });
  const result = service.submit(user, attempt.attemptId, wrong);
  assert.equal(result.results.length, 5);
  assert.ok(result.results.every((item) => item.why));
  assert.deepEqual(service.progress(user), before);
  assert.throws(() => service.startAttempt(user, 'review', 'no-existe'), (error) => error.status === 404);
  // El repaso general también funciona y no aparece en el historial académico del panel.
  const general = service.startAttempt(user, 'review', 'general');
  assert.equal(general.questions.length, 5);
  db.close();
});

test('programming challenges keep hidden tests on the server and build an executable harness', () => {
  assert.ok(CHALLENGES.length >= 6);
  assert.equal(new Set(CHALLENGES.map((item) => item.id)).size, CHALLENGES.length);
  for (const challenge of CHALLENGES) {
    assert.ok(challenge.tests.length >= 4, challenge.id);
    assert.ok(challenge.hints.length >= 3, challenge.id);
    assert.equal(challenge.steps.length, 4, challenge.id);
    assert.ok(challenge.explanation && challenge.commonErrors.length > 0, challenge.id);
    const publicView = publicChallenge(challenge);
    assert.ok(!('tests' in publicView), `${challenge.id}: las pruebas no deben ir en la vista pública`);
    assert.equal(publicView.testCount, challenge.tests.length);
    const code = buildChallengeCode(challenge, challenge.starter);
    assert.ok(code.includes('__TEST__|OK|') && code.includes('__SUMMARY__'), challenge.id);
    for (const item of challenge.tests) assert.ok(code.includes(item.check), challenge.id);
  }
  const example = getChallenge('tiene-duplicados');
  const withUsing = buildChallengeCode(example, 'using System.Linq;\n' + example.starter);
  assert.match(withUsing, /^using System\.Linq;\n/);
  assert.throws(() => buildChallengeCode(example, '   '), (error) => error.status === 400);
  assert.throws(() => buildChallengeCode(example, 'x'.repeat(30_001)), (error) => error.status === 400);
  assert.equal(getChallenge('no-existe'), null);
});
