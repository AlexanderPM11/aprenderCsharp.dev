import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHASES, LESSONS } from '../src/data/course.js';
import {
  createStore, grade, isExamUnlocked, percent, hasCertificate, emptyState,
} from '../src/lib/progress.js';

const memory = (initial) => {
  const data = new Map(initial ? [['aprendecsharp:v1', initial]] : []);
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  };
};
const broken = {
  getItem() { throw new Error('denied'); },
  setItem() { throw new Error('denied'); },
  removeItem() { throw new Error('denied'); },
};

test('curriculum matches the syllabus', () => {
  assert.deepEqual(PHASES.map((p) => p.lessons.length), [8, 7, 6, 8, 6]);
  assert.equal(LESSONS.length, 35);
  assert.equal(LESSONS[0].path, '/fase-1/leccion-1');
  assert.equal(LESSONS.at(-1).path, '/fase-5/leccion-6');
});

test('completed lessons persist and can be unmarked', () => {
  const storage = memory();
  createStore(storage).setLesson('fase-1/leccion-1', true);
  assert.deepEqual(createStore(storage).get().lessons, ['fase-1/leccion-1']);
  createStore(storage).setLesson('fase-1/leccion-1', false);
  assert.deepEqual(createStore(storage).get().lessons, []);
});

test('keeps working when storage throws or is missing', () => {
  for (const storage of [broken, null]) {
    const store = createStore(storage);
    store.setLesson('fase-1/leccion-1', true);
    assert.equal(store.get().lessons.length, 1);
    assert.equal(store.persistent, false);
    store.reset();
    assert.equal(store.get().lessons.length, 0);
  }
});

test('ignores corrupted saved data', () => {
  for (const raw of ['{bad', 'null', '{"lessons":5,"exams":[]}']) {
    assert.deepEqual(createStore(memory(raw)).get(), emptyState());
  }
});

test('grade passes at 70 percent', () => {
  const answers = Array(10).fill(0);
  const picks = (ok) => answers.map((_, i) => (i < ok ? 0 : 1));
  assert.deepEqual(grade(answers, picks(7)), { score: 70, passed: true });
  assert.deepEqual(grade(answers, picks(6)), { score: 60, passed: false });
});

test('exam keeps the best score', () => {
  const store = createStore(memory());
  store.setExam(1, 80);
  store.setExam(1, 50);
  assert.equal(store.get().exams[1], 80);
});

test('exam unlocks only with every lesson of its phase', () => {
  const state = emptyState();
  state.lessons = PHASES[0].lessons.slice(1).map((l) => l.id);
  assert.equal(isExamUnlocked(state, 1), false);
  state.lessons.push(PHASES[0].lessons[0].id);
  assert.equal(isExamUnlocked(state, 1), true);
  assert.equal(isExamUnlocked(state, 2), false);
});

test('percent and certificate', () => {
  const state = emptyState();
  assert.equal(percent(state), 0);
  state.lessons = LESSONS.map((l) => l.id);
  state.exams = { 1: 70, 2: 70, 3: 70, 4: 70 };
  assert.equal(hasCertificate(state), false);
  state.exams[5] = 70;
  assert.equal(hasCertificate(state), true);
  assert.equal(percent(state), 100);
});

test('reset clears saved progress', () => {
  const storage = memory();
  const store = createStore(storage);
  store.setExam(1, 90);
  store.reset();
  assert.deepEqual(createStore(storage).get(), emptyState());
});
