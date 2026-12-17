// Cálculos sobre el progreso (que entrega el servidor) y las casillas de proyectos (locales).
import { PHASES, LESSONS, PASS_SCORE } from '../data/course.js';

const KEY = 'aprendecsharp:v1';

export const emptyState = () => ({ lessons: [], quiz: [], exercise: [], exams: {}, certificate: null });

/** Casillas del checklist de proyectos. No cuentan para el certificado. */
export function createChecks(storage) {
  let checks = [];
  try {
    const saved = JSON.parse(storage?.getItem(KEY))?.checks;
    if (Array.isArray(saved)) checks = saved;
  } catch { /* sin almacenamiento o datos dañados */ }
  const save = () => {
    try { storage?.setItem(KEY, JSON.stringify({ checks })); } catch { /* sin guardado */ }
  };
  return {
    get: () => checks,
    set(id, on) {
      checks = on ? [...new Set([...checks, id])] : checks.filter((x) => x !== id);
      save();
    },
    reset() { checks = []; save(); },
  };
}

export const completedInPhase = (state, number) =>
  PHASES[number - 1].lessons.filter((l) => state.lessons.includes(l.id)).length;

export const isExamUnlocked = (state, number) =>
  completedInPhase(state, number) === PHASES[number - 1].lessons.length;

export const isExamPassed = (state, number) => (state.exams[number] ?? 0) >= PASS_SCORE;

export const completedLessons = (state) => LESSONS.filter((l) => state.lessons.includes(l.id)).length;

export const passedExams = (state) => PHASES.filter((p) => isExamPassed(state, p.number)).length;

/** Porcentaje total: lecciones completadas más exámenes aprobados. */
export const percent = (state) =>
  Math.round(((completedLessons(state) + passedExams(state)) / (LESSONS.length + PHASES.length)) * 100);

function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export const projectChecks = createChecks(typeof window === 'undefined' ? null : browserStorage());
