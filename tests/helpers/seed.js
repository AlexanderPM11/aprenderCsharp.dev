// El temario y el banco tal como salen de la semilla versionada, para las pruebas.
import { readFileSync } from 'node:fs';

const read = (name) => JSON.parse(readFileSync(new URL(`../../src/server/seed/${name}`, import.meta.url), 'utf8'));

export const COURSE = read('course.json');
export const MODULES = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => read(`fase-${n}.json`));
export const PHASES = MODULES.map((m) => ({
  key: m.examKey ?? String(m.number),
  examKey: m.examKey ?? String(m.number),
  number: m.number,
  title: m.title,
  path: `/fase-${m.number}`,
  examPath: `/fase-${m.number}/examen`,
  lessons: m.lessons.map((l) => ({ ...l, id: l.key, path: `/${l.key}` })),
}));
export const LESSONS = PHASES.flatMap((p) => p.lessons);
export const bank = Object.fromEntries(MODULES.map((m) => [m.number, {
  lessons: Object.fromEntries(m.lessons.map((l) => [l.number, { questions: l.quiz, exercise: l.exercise }])),
  exam: m.exam,
}]));
