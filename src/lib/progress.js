// Cálculos sobre el progreso (que entrega el servidor) y las casillas de proyectos (locales).
import { PASS_SCORE } from './rules.js';

const KEY = 'aprendecsharp:v1';

// Módulos publicados: [{ key, lessons: [{ id }], hasExam }]. El servidor los incrusta en cada página.
let modules = [];
export function setCurriculum(list) { modules = list; }
if (typeof document !== 'undefined') {
  const data = document.getElementById('curriculum');
  if (data) setCurriculum(JSON.parse(data.textContent));
}

export const emptyState = () => ({ lessons: [], quiz: [], exercise: [], exams: {}, certificate: null, certificates: {} });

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

const lessonsOf = (key) => modules.find((m) => m.key === String(key))?.lessons ?? [];
const done = (state, lessons) => lessons.filter((l) => state.lessons.includes(l.id)).length;
const withExam = () => modules.filter((m) => m.hasExam !== false);

export const completedInPhase = (state, key) => done(state, lessonsOf(key));

export const isExamUnlocked = (state, key) => completedInPhase(state, key) === lessonsOf(key).length;

export const isExamPassed = (state, key) => (state.exams[key] ?? 0) >= PASS_SCORE;

export const totalLessons = () => modules.flatMap((m) => m.lessons).length;

export const completedLessons = (state) => done(state, modules.flatMap((m) => m.lessons));

export const totalExams = () => withExam().length;

export const passedExams = (state) => withExam().filter((m) => isExamPassed(state, m.key)).length;

/** Porcentaje total: lecciones completadas más exámenes aprobados. */
export const percent = (state) => {
  const total = totalLessons() + totalExams();
  return total ? Math.round(((completedLessons(state) + passedExams(state)) / total) * 100) : 0;
};

function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export const projectChecks = createChecks(typeof window === 'undefined' ? null : browserStorage());