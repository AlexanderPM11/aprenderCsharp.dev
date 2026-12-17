// Comportamiento común: tema, menú móvil, indicadores de progreso y botón "Copiar".
import { store, percent, completedLessons, completedInPhase, isExamUnlocked, isExamPassed } from '../lib/progress.js';
import { LESSONS } from '../data/course.js';

const $$ = (selector) => document.querySelectorAll(selector);

export function renderProgress() {
  const state = store.get();
  const total = percent(state);
  $$('[data-progress-bar]').forEach((el) => { el.value = total; });
  $$('[data-progress-label]').forEach((el) => {
    el.textContent = `${total}% · ${completedLessons(state)}/${LESSONS.length} lecciones`;
  });
  $$('[data-lesson]').forEach((el) => el.classList.toggle('done', state.lessons.includes(el.dataset.lesson)));
  $$('[data-phase-done]').forEach((el) => { el.textContent = completedInPhase(state, Number(el.dataset.phaseDone)); });
  $$('[data-exam-state]').forEach((el) => {
    const number = Number(el.dataset.examState);
    const score = state.exams[number];
    let text = isExamUnlocked(state, number) ? 'Disponible' : 'Bloqueado';
    if (score !== undefined) text = `${isExamPassed(state, number) ? 'Aprobado' : 'No aprobado'}: ${score}%`;
    el.textContent = `(${text})`;
  });
  $$('[data-storage-warning]').forEach((el) => { el.hidden = store.persistent; });
}

const themeButton = document.querySelector('[data-theme-toggle]');
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => (document.documentElement.dataset.theme ?? (systemDark.matches ? 'dark' : 'light')) === 'dark';
const labelTheme = () => { themeButton.textContent = isDark() ? 'Modo claro' : 'Modo oscuro'; };

themeButton.addEventListener('click', () => {
  const theme = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('aprendecsharp:theme', theme); } catch { /* sin guardado */ }
  labelTheme();
});
systemDark.addEventListener('change', labelTheme);
labelTheme();

const menuButton = document.querySelector('[data-menu-toggle]');
menuButton.addEventListener('click', () => {
  const open = document.querySelector('.sidebar').classList.toggle('open');
  menuButton.setAttribute('aria-expanded', String(open));
});

$$('[data-copy]').forEach((button) => button.addEventListener('click', async () => {
  const text = document.querySelector(button.dataset.copy).textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copiado';
  } catch {
    button.textContent = 'No se pudo copiar';
  }
  setTimeout(() => { button.textContent = 'Copiar'; }, 2000);
}));

// Al volver atrás o cambiar de pestaña, refleja lo guardado.
const refresh = () => { store.reload(); renderProgress(); };
addEventListener('pageshow', refresh);
addEventListener('storage', refresh);
renderProgress();
