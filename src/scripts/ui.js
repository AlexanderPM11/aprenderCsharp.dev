// Comportamiento común: tema, menú móvil, indicadores de progreso y botón "Copiar".
import { percent, completedLessons, completedInPhase, totalLessons, isExamUnlocked, isExamPassed, emptyState } from '../lib/progress.js';
import { onSession, refresh } from './session.js';

const $$ = (selector) => document.querySelectorAll(selector);

function renderProgress(state) {
  const total = percent(state);
  $$('[data-progress-bar]').forEach((el) => { el.value = total; });
  $$('[data-progress-label]').forEach((el) => {
    const long = document.createElement('span');
    long.className = 'long';
    long.textContent = ' lecciones';
    el.replaceChildren(`${total}% · ${completedLessons(state)}/${totalLessons()}`, long);
  });
  $$('[data-lesson]').forEach((el) => el.classList.toggle('done', state.lessons.includes(el.dataset.lesson)));
  $$('[data-phase-done]').forEach((el) => { el.textContent = completedInPhase(state, el.dataset.phaseDone); });
  $$('[data-exam-state]').forEach((el) => {
    const key = el.dataset.examState;
    const score = state.exams[key];
    let text = isExamUnlocked(state, key) ? 'Disponible' : 'Bloqueado';
    if (score !== undefined) text = `${isExamPassed(state, key) ? 'Aprobado' : 'No aprobado'}: ${score}%`;
    el.textContent = `(${text})`;
  });
}

const themeButton = document.querySelector('[data-theme-toggle]');
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => (document.documentElement.dataset.theme ?? (systemDark.matches ? 'dark' : 'light')) === 'dark';
const labelTheme = () => {
  const label = isDark() ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
  themeButton.setAttribute('aria-label', label);
  themeButton.title = label;
};

themeButton.addEventListener('click', () => {
  const theme = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('aprendecsharp:theme', theme); } catch { /* sin guardado */ }
  labelTheme();
});
systemDark.addEventListener('change', labelTheme);
labelTheme();

$$('[data-copy]').forEach((button) => button.addEventListener('click', async () => {
  const source = document.querySelector(button.dataset.copy);
  const text = source.value ?? source.textContent; // en el editor, lo que hayas escrito
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copiado';
  } catch {
    button.textContent = 'No se pudo copiar';
  }
  setTimeout(() => { button.textContent = 'Copiar'; }, 2000);
}));

onSession(({ user, progress }) => {
  renderProgress(progress);
  $$('[data-account]').forEach((el) => { el.textContent = user ? user.name.split(' ')[0] : 'Entrar'; });
  // El enlace es solo comodidad: el panel comprueba el permiso en el servidor.
  $$('[data-admin-link]').forEach((el) => { el.hidden = !user || user.role === 'student'; });
});
renderProgress(emptyState());
// Al volver atrás o a esta pestaña, pide de nuevo el estado al servidor.
addEventListener('pageshow', (event) => { if (event.persisted) refresh(); });
addEventListener('focus', () => refresh());
