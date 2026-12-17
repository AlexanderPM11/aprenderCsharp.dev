import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHASES, LESSONS } from './helpers/seed.js';
import { createChecks, isExamUnlocked, percent, emptyState, setCurriculum } from '../src/lib/progress.js';

setCurriculum(PHASES);

test('curriculum matches the syllabus', () => {
  assert.deepEqual(PHASES.map((p) => p.lessons.length), [4, 4, 4, 8, 7, 6, 8, 6]);
  assert.equal(LESSONS.length, 47);
  assert.equal(LESSONS[0].path, '/fase-1/leccion-1');
  assert.equal(LESSONS.at(-1).path, '/fase-8/leccion-6');
  assert.deepEqual(PHASES.map((p) => p.examKey), ['inicio', 'logica', 'poo', '1', '2', '3', '4', '5']);
});

test('project checklist persists and survives a broken storage', () => {
  const data = new Map();
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  createChecks(storage).set('banco:0', true);
  assert.deepEqual(createChecks(storage).get(), ['banco:0']);
  const broken = createChecks({ getItem() { throw new Error(); }, setItem() { throw new Error(); } });
  broken.set('x', true);
  assert.deepEqual(broken.get(), ['x']);
});

test('exam unlock and percent follow the server state', () => {
  const state = emptyState();
  const key = PHASES[0].examKey;
  state.lessons = PHASES[0].lessons.slice(1).map((l) => l.id);
  assert.equal(isExamUnlocked(state, key), false);
  state.lessons.push(PHASES[0].lessons[0].id);
  assert.equal(isExamUnlocked(state, key), true);
  state.lessons = LESSONS.map((l) => l.id);
  state.exams = Object.fromEntries(PHASES.map((phase, i) => [phase.examKey, i === PHASES.length - 1 ? 60 : 70]));
  assert.equal(percent(state), 98);
});
