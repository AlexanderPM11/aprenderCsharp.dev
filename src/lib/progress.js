// Motor de progreso. Funciona aunque localStorage falle: entonces solo vive en memoria.
import { PHASES, LESSONS, PASS_SCORE } from '../data/course.js';

const KEY = 'aprendecsharp:v1';

export const emptyState = () => ({ lessons: [], exams: {}, checks: [] });

function parse(raw) {
  try {
    const data = JSON.parse(raw);
    const valid = Array.isArray(data?.lessons)
      && data.exams && typeof data.exams === 'object' && !Array.isArray(data.exams);
    if (!valid) return emptyState();
    return { lessons: data.lessons, exams: data.exams, checks: Array.isArray(data.checks) ? data.checks : [] };
  } catch {
    return emptyState();
  }
}

export function createStore(storage) {
  let persistent = Boolean(storage);
  let state = emptyState();
  try {
    state = parse(storage?.getItem(KEY));
  } catch {
    persistent = false;
  }

  const attempt = (action) => {
    try {
      if (!storage) return;
      action();
    } catch {
      persistent = false;
    }
  };
  const save = () => attempt(() => storage.setItem(KEY, JSON.stringify(state)));
  const toggle = (list, id, on) => (on ? [...new Set([...list, id])] : list.filter((x) => x !== id));

  return {
    get persistent() { return persistent; },
    get: () => state,
    // Vuelve a leer lo guardado (por si otra pestaña cambió algo).
    reload() {
      attempt(() => { if (persistent) state = parse(storage.getItem(KEY)); });
    },
    setLesson(id, done) {
      state = { ...state, lessons: toggle(state.lessons, id, done) };
      save();
    },
    setCheck(id, done) {
      state = { ...state, checks: toggle(state.checks, id, done) };
      save();
    },
    // Guarda la mejor nota: repetir un examen nunca la baja.
    setExam(phase, score) {
      const best = Math.max(score, state.exams[phase] ?? 0);
      state = { ...state, exams: { ...state.exams, [phase]: best } };
      save();
    },
    reset() {
      state = emptyState();
      attempt(() => storage.removeItem(KEY));
    },
  };
}

/** answers: índice correcto de cada pregunta. picks: índice elegido. */
export function grade(answers, picks) {
  const hits = answers.filter((answer, i) => picks[i] === answer).length;
  const score = Math.round((hits / answers.length) * 100);
  return { score, passed: score >= PASS_SCORE };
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

export const hasCertificate = (state) => passedExams(state) === PHASES.length;

function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Almacén compartido por todos los scripts de la página. */
export const store = createStore(typeof window === 'undefined' ? null : browserStorage());
