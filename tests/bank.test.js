// Estructura del banco de evaluaciones que se siembra.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHASES, bank as seeded } from './helpers/seed.js';
import { validateQuestion } from '../src/server/content.js';

const distinct = (list) => new Set(list).size === list.length;
const index = (value, list) => Number.isInteger(value) && value >= 0 && value < list.length;

function checkQuestion(item) {
  assert.ok(item.why && (item.q ?? item.prompt), JSON.stringify(item).slice(0, 80));
  if (item.type === 'choice' || item.type === 'case' || item.type === 'bug' || item.type === 'analysis') {
    assert.equal(item.options.length, 4, item.q);
    assert.ok(distinct(item.options) && index(item.answer, item.options), item.q);
    if (item.type === 'case') assert.ok(item.scenario, item.q);
    if (item.type === 'bug' || item.type === 'analysis') assert.ok(item.code, item.q);
  } else if (item.type === 'multi') {
    assert.ok([4, 5].includes(item.options.length) && distinct(item.options), item.q);
    assert.ok(item.answers.length >= 2 && item.answers.length < item.options.length, item.q);
    assert.ok(distinct(item.answers) && item.answers.every((a) => index(a, item.options)), item.q);
  } else if (item.type === 'truefalse') {
    assert.equal(typeof item.answer, 'boolean', item.q);
    assert.equal(item.reasons.length, 3, item.q);
    assert.ok(distinct(item.reasons) && index(item.reason, item.reasons), item.q);
  } else if (item.type === 'order') {
    assert.ok(item.prompt && item.lines.length >= 2 && distinct(item.lines), item.prompt);
  } else if (item.type === 'output') {
    assert.ok(item.prompt && item.code && item.answer, item.prompt);
  } else if (item.type === 'problem') {
    assert.ok(item.prompt && item.answer, item.prompt);
  } else if (item.type === 'code') {
    assert.ok(item.prompt && item.answer, item.prompt);
  } else assert.fail(`tipo desconocido: ${item.type}`);
}

const count = (list, type) => list.filter((item) => item.type === type).length;

for (const phase of PHASES) {
  test(`phase ${phase.number} bank is complete and demanding`, () => {
    const bank = seeded[phase.number];
    for (const lesson of Object.values(bank.lessons)) {
      lesson.questions.forEach((item) => validateQuestion(item, 'quiz'));
      validateQuestion(lesson.exercise, 'exercise');
    }
    bank.exam.forEach((item) => validateQuestion(item, 'exam'));
    assert.equal(Object.keys(bank.lessons).length, phase.lessons.length);
    for (let n = 1; n <= phase.lessons.length; n++) {
      const { questions, exercise } = bank.lessons[n];
      assert.equal(questions.length, 6, `lección ${n}`);
      questions.forEach(checkQuestion);
      assert.ok(count(questions, 'case') >= 2, `lección ${n}: casos`);
      assert.ok(count(questions, 'truefalse') >= 1 && count(questions, 'multi') >= 1, `lección ${n}: formatos`);
      if (phase.number <= 3) {
        assert.ok(count(questions, 'bug') >= 1 && count(questions, 'analysis') >= 1, `lección ${n}: análisis de código`);
      }
      assert.ok(exercise.prompt && exercise.why, `lección ${n}: ejercicio`);
      if (exercise.type === 'order') assert.ok(exercise.lines.length >= 4 && distinct(exercise.lines), `lección ${n}`);
      else if (exercise.type === 'output') assert.ok(exercise.code && exercise.answer, `lección ${n}`);
      else if (exercise.type === 'problem') assert.ok(exercise.answer, `lección ${n}`);
      else assert.ok(exercise.type === 'code' && exercise.answer, `lección ${n}`);
    }
    assert.equal(bank.exam.length, phase.number <= 3 ? 18 : 16);
    bank.exam.forEach(checkQuestion);
    assert.ok(count(bank.exam, 'case') >= 4 && count(bank.exam, 'truefalse') >= 2 && count(bank.exam, 'multi') >= 2, 'formatos del examen');
    if (phase.number <= 3) {
      for (const type of ['bug', 'analysis', 'output', 'order', 'problem', 'code']) {
        assert.ok(count(bank.exam, type) >= 1, `examen: ${type}`);
      }
    }
    const all = [...Object.values(bank.lessons).flatMap((l) => l.questions), ...bank.exam]
      .map((item) => `${item.type}|${item.q ?? item.prompt ?? ''}|${item.scenario ?? ''}|${item.code ?? ''}|${item.starter ?? ''}|${(item.lines ?? []).join('|')}`);
    assert.ok(distinct(all), 'preguntas repetidas');
  });
}
