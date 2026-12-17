// Utilidades del panel: avisos, diálogos de confirmación, acciones declarativas y tareas.
import { api } from './session.js';

export { api };

const make = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

/** Aviso temporal. tone: 'ok' | 'bad'. Los errores se quedan hasta cerrarlos. */
export function toast(message, tone = 'ok') {
  const close = make('button', { type: 'button', className: 'icon-button', textContent: '✕' });
  close.setAttribute('aria-label', 'Cerrar aviso');
  const note = make('div', { className: `toast ${tone}` }, make('span', { textContent: message }), close);
  note.setAttribute('role', tone === 'bad' ? 'alert' : 'status');
  close.addEventListener('click', () => note.remove());
  document.querySelector('[data-toasts]').append(note);
  if (tone !== 'bad') setTimeout(() => note.remove(), 6000);
}

/** Aviso que se muestra después de recargar la página. */
export function flash(message, tone = 'ok') {
  sessionStorage.setItem('admin:flash', JSON.stringify([message, tone]));
}

/**
 * Diálogo de confirmación. Devuelve null si se cancela, o los valores:
 * fields: [{ name, label, type, value, required, options: [[valor, texto]] }]
 * phrase: texto que hay que escribir; password: true pide la contraseña propia.
 * submit(valores): opcional; si falla, el error se muestra y el diálogo sigue abierto.
 */
export function dialog({ title, message = '', confirmLabel = 'Confirmar', danger = false, phrase, password = false, fields = [], submit }) {
  const all = [...fields];
  if (phrase) all.push({ name: 'confirm', label: `Escribe "${phrase}" para confirmar`, required: true, autocomplete: 'off' });
  if (password) all.push({ name: 'password', label: 'Tu contraseña', type: 'password', required: true, autocomplete: 'current-password' });

  const error = make('p', { className: 'auth-error' });
  error.setAttribute('role', 'alert');
  const inputs = all.map((field) => {
    let input;
    if (field.options) {
      input = make('select', { name: field.name }, ...field.options.map(([value, text]) => make('option', { value, textContent: text })));
    } else if (field.type === 'textarea') {
      input = make('textarea', { name: field.name, rows: 5 });
    } else {
      input = make('input', { name: field.name, type: field.type ?? 'text' });
    }
    if (field.value !== undefined) input[field.type === 'checkbox' ? 'checked' : 'value'] = field.value;
    input.required = Boolean(field.required);
    if (field.autocomplete) input.autocomplete = field.autocomplete;
    return make('label', {}, field.label, input);
  });
  const cancel = make('button', { type: 'button', className: 'secondary', textContent: 'Cancelar' });
  const accept = make('button', { type: 'submit', textContent: confirmLabel, className: danger ? 'danger' : '' });
  const form = make('form', {}, make('h2', { textContent: title }), make('p', { textContent: message }), ...inputs, error,
    make('div', { className: 'actions' }, cancel, accept));
  const box = make('dialog', { className: 'modal' }, form);
  box.setAttribute('aria-label', title);
  document.body.append(box);
  box.showModal();

  return new Promise((resolve) => {
    let result = null;
    box.addEventListener('close', () => { box.remove(); resolve(result); });
    cancel.addEventListener('click', () => box.close());
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      for (const field of fields) if (field.type === 'checkbox') values[field.name] = field.name in values;
      error.textContent = '';
      accept.disabled = true;
      try {
        result = submit ? { values, response: await submit(values) } : values;
        box.close();
      } catch (failure) {
        error.textContent = failure.status ? failure.message : 'No hay conexión con el servidor.';
        accept.disabled = false;
      }
    });
  });
}

/** Sigue una tarea en segundo plano mostrando su avance dentro de container. */
export async function watchJob(id, container = document.querySelector('[data-job-status]')) {
  const bar = make('progress', { max: 100, value: 0 });
  const label = make('span', { textContent: 'En cola…' });
  const box = make('div', { className: 'job' }, bar, label);
  box.setAttribute('role', 'status');
  container.replaceChildren(box);
  for (;;) {
    let job;
    try {
      ({ job } = await api(`/api/admin/jobs/${id}`));
    } catch (error) {
      // 503: el sitio está en mantenimiento (una restauración en curso).
      if (error.status !== 503) throw error;
      await new Promise((ok) => setTimeout(ok, 700));
      continue;
    }
    bar.value = job.progress;
    const state = { queued: 'En cola…', running: 'En curso', done: 'Terminada', failed: 'Falló' }[job.status];
    label.textContent = `${state} · ${job.progress}%${job.message ? ` · ${job.message}` : ''}`;
    if (job.status === 'done' || job.status === 'failed') return job;
    await new Promise((ok) => setTimeout(ok, 700));
  }
}

async function done(button, response) {
  if (response?.jobId) {
    const job = await watchJob(response.jobId);
    flash(job.status === 'done' ? (button.dataset.success ?? 'Tarea terminada.') : `La tarea falló: ${job.message}`, job.status === 'done' ? 'ok' : 'bad');
    location.reload();
    return;
  }
  const message = response?.message ?? button.dataset.success ?? 'Hecho.';
  const tone = response?.ok === false ? 'bad' : 'ok';
  if (button.dataset.reload === 'false') toast(message, tone);
  else { flash(message, tone); location.reload(); }
}

// <button data-action="/api/admin/..." data-method data-body='{}' data-title data-message
//   data-confirm-label data-phrase data-password data-danger data-success data-reload="false">
document.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const { action, method = 'POST', body, title, message, confirmLabel, phrase, password, danger } = button.dataset;
  const send = (extra = {}) => api(action, { ...JSON.parse(body ?? '{}'), ...extra }, method);
  button.disabled = true;
  try {
    if (title) {
      const answered = await dialog({
        title, message, confirmLabel, phrase, password: password !== undefined, danger: danger !== undefined, submit: send,
      });
      if (answered) await done(button, answered.response);
    } else {
      await done(button, await send());
    }
  } catch (failure) {
    toast(failure.status ? failure.message : 'No hay conexión con el servidor.', 'bad');
  } finally {
    button.disabled = false;
  }
});

const saved = sessionStorage.getItem('admin:flash');
if (saved) {
  sessionStorage.removeItem('admin:flash');
  toast(...JSON.parse(saved));
}
