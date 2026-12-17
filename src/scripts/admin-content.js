// Formularios de cursos, módulos y lecciones, y el editor de preguntas.
// El servidor valida todo: aquí solo se recogen los datos y se muestra su respuesta.
import { api, toast, flash } from './admin.js';

const make = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const failure = (error) => toast(error.status ? error.message : 'No hay conexión con el servidor.', 'bad');

// <form data-content-form="/api/..." data-goto="/admin/cursos/leccion/"> con campos por name.
// data-type: 'lines' (una por línea), 'bool' (casilla).
for (const form of document.querySelectorAll('form[data-content-form]')) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = {};
    for (const field of form.querySelectorAll('[name]')) {
      const value = field.dataset.type === 'bool' ? field.checked
        : field.dataset.type === 'lines' ? field.value.split('\n').map((line) => line.trim()).filter(Boolean)
        : field.value;
      if (field.name.startsWith('project.')) (data.project ??= {})[field.name.slice(8)] = value;
      else data[field.name] = value;
    }
    if (data.project) {
      const filled = Object.values(data.project).some((value) => (Array.isArray(value) ? value.length > 0 : String(value).trim()));
      if (!filled) data.project = null;
    }
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const { id, message } = await api(form.dataset.contentForm, data);
      flash(message);
      if (form.dataset.goto) location.href = `${form.dataset.goto}${id}`;
      else location.reload();
    } catch (error) {
      failure(error);
      button.disabled = false;
    }
  });
}

// ----- Editor de preguntas -----

const TYPES = {
  choice: 'Opción única', multi: 'Varias correctas', truefalse: 'Verdadero o falso con justificación',
  case: 'Caso', bug: 'Encontrar el error (código)', analysis: 'Analizar código',
  output: 'Escribir la salida', order: 'Ordenar líneas', problem: 'Problema abierto', code: 'Escribir código',
};
let groups = 0;

function area(label, value = '', { code = false, rows = 2 } = {}) {
  const input = make('textarea', { rows, value, className: code ? 'code' : '' });
  return { node: make('label', {}, label, input), read: () => input.value };
}

/** Lista de textos; mark: 'radio' (una correcta), 'checkbox' (varias) o null (sin marcar). */
function options(label, values, mark, correct = [], code = false) {
  const name = `opcion-${++groups}`;
  const list = make('div', { className: 'content-form' });
  const add = (value = '', checked = false) => {
    const text = make('textarea', { rows: code ? 1 : 2, value, className: code ? 'code' : '' });
    text.setAttribute('aria-label', label);
    const remove = make('button', { type: 'button', className: 'secondary', textContent: 'Quitar' });
    const row = make('div', { className: 'option' }, text, remove);
    if (mark) {
      const input = make('input', { type: mark, name, checked });
      input.setAttribute('aria-label', 'Es correcta');
      row.prepend(input);
    }
    remove.addEventListener('click', () => row.remove());
    list.append(row);
  };
  values.forEach((value, i) => add(value, correct.includes(i)));
  for (let i = values.length; i < 2; i++) add();
  const more = make('button', { type: 'button', className: 'secondary', textContent: 'Añadir' });
  more.addEventListener('click', () => add());
  const node = make('fieldset', {}, make('legend', { textContent: label }), list, more);
  const rows = () => [...list.children];
  return {
    node,
    read: () => rows().map((row) => row.querySelector('textarea').value),
    correct: () => rows().flatMap((row, i) => (row.querySelector('input')?.checked ? [i] : [])),
  };
}

/** Campos propios de cada tipo. Devuelve [nodos, función que lee la pregunta]. */
function fields(type, item) {
  const why = area('Explicación que se muestra al aprobar', item.why);
  const altText = (item.alternatives ?? []).join('\n');
  const readAlternatives = (input) => input.read().split('\n').map((line) => line.trim()).filter(Boolean);
  if (type === 'output') {
    const prompt = area('Enunciado', item.prompt ?? item.q);
    const code = area('Código', item.code, { code: true, rows: 6 });
    const answer = area('Salida esperada', typeof item.answer === 'string' ? item.answer : '', { code: true, rows: 3 });
    const alternatives = area('Otras salidas aceptadas (opcional, una por línea)', altText, { code: true, rows: 2 });
    return [[prompt, code, answer, alternatives, why], () => {
      const alts = readAlternatives(alternatives);
      return { type, prompt: prompt.read(), code: code.read(), answer: answer.read(), ...(alts.length && { alternatives: alts }), why: why.read() };
    }];
  }
  if (type === 'order') {
    const prompt = area('Enunciado', item.prompt ?? item.q);
    const lines = options('Líneas en el orden correcto', item.lines ?? [], null, [], true);
    return [[prompt, lines, why], () => ({ type, prompt: prompt.read(), lines: lines.read(), why: why.read() })];
  }
  if (type === 'problem') {
    const prompt = area('Enunciado', item.prompt ?? item.q);
    const code = area('Código de apoyo (opcional)', item.code, { code: true, rows: 4 });
    const answer = area('Respuesta esperada', typeof item.answer === 'string' ? item.answer : '', { rows: 2 });
    const alternatives = area('Otras respuestas aceptadas (opcional, una por línea)', altText, { rows: 2 });
    return [[prompt, code, answer, alternatives, why], () => {
      const alts = readAlternatives(alternatives);
      return { type, prompt: prompt.read(), ...(code.read().trim() && { code: code.read() }), answer: answer.read(), ...(alts.length && { alternatives: alts }), why: why.read() };
    }];
  }
  if (type === 'code') {
    const prompt = area('Enunciado', item.prompt ?? item.q);
    const starter = area('Código inicial (opcional)', item.starter, { code: true, rows: 5 });
    const answer = area('Solución esperada', typeof item.answer === 'string' ? item.answer : '', { code: true, rows: 5 });
    const alternatives = area('Soluciones alternativas (opcional, una por línea)', altText, { code: true, rows: 3 });
    return [[prompt, starter, answer, alternatives, why], () => {
      const alts = readAlternatives(alternatives);
      return { type, prompt: prompt.read(), ...(starter.read().trim() && { starter: starter.read() }), answer: answer.read(), ...(alts.length && { alternatives: alts }), why: why.read() };
    }];
  }
  const scenario = area('Situación (opcional)', item.scenario);
  const q = area('Pregunta', item.q ?? item.prompt);
  const codeLabel = type === 'bug' || type === 'analysis' ? 'Código' : 'Código (opcional)';
  const code = area(codeLabel, item.code, { code: true, rows: 5 });
  const common = () => ({
    type, q: q.read(), why: why.read(),
    ...(scenario.read().trim() && { scenario: scenario.read() }), ...(code.read().trim() && { code: code.read() }),
  });
  if (type === 'truefalse') {
    const select = make('select', {}, make('option', { value: 'true', textContent: 'Verdadero' }), make('option', { value: 'false', textContent: 'Falso' }));
    select.value = String(item.answer !== false);
    const reasons = options('Justificaciones (marca la correcta)', item.reasons ?? [], 'radio', [item.reason]);
    return [[scenario, q, code, { node: make('label', {}, 'Respuesta', select) }, reasons, why],
      () => ({ ...common(), answer: select.value === 'true', reasons: reasons.read(), reason: reasons.correct()[0] })];
  }
  const multi = type === 'multi';
  const list = options(multi ? 'Opciones (marca todas las correctas)' : 'Opciones (marca la correcta)',
    item.options ?? [], multi ? 'checkbox' : 'radio', multi ? item.answers ?? [] : [item.answer]);
  return [[scenario, q, code, list, why], () => ({
    ...common(), options: list.read(), ...(multi ? { answers: list.correct() } : { answer: list.correct()[0] }),
  })];
}

function editor(root) {
  const { questionsUrl: url, scope } = root.dataset;
  const source = JSON.parse(root.querySelector('script[type="application/json"]').textContent);
  const list = make('div');
  const readers = new Map();
  const types = Object.entries(TYPES);

  const save = make('button', { type: 'button', textContent: 'Guardar' });
  const more = make('button', { type: 'button', className: 'secondary', textContent: scope === 'exercise' ? 'Añadir ejercicio' : 'Añadir pregunta' });
  // Una lección tiene como mucho un ejercicio.
  const limit = () => { more.hidden = scope === 'exercise' && list.children.length >= 1; };

  function add(item) {
    const select = make('select', {}, ...types.map(([value, textContent]) => make('option', { value, textContent })));
    select.value = item.type ?? 'choice';
    const body = make('div', { className: 'question-item' });
    const remove = make('button', { type: 'button', className: 'secondary danger', textContent: 'Quitar pregunta' });
    const box = make('fieldset', { className: 'question-item' }, make('legend', { textContent: 'Pregunta' }),
      make('label', {}, 'Tipo', select), body, make('div', {}, remove));
    let current = item;
    const draw = () => {
      const [parts, read] = fields(select.value, current);
      body.replaceChildren(...parts.map((part) => part.node));
      readers.set(box, read);
    };
    // Al cambiar de tipo se conserva lo ya escrito.
    select.addEventListener('change', () => { current = readers.get(box)(); draw(); });
    remove.addEventListener('click', () => { box.remove(); readers.delete(box); limit(); });
    draw();
    list.append(box);
    limit();
  }

  source.forEach(add);
  more.addEventListener('click', () => add({ type: scope === 'exercise' ? 'output' : 'choice' }));
  save.addEventListener('click', async () => {
    save.disabled = true;
    try {
      const items = [...list.children].map((box) => readers.get(box)());
      const { message } = await api(url, { ...(scope !== 'exam' && { scope }), items }, 'PUT');
      toast(message);
    } catch (error) {
      failure(error);
    }
    save.disabled = false;
  });
  root.append(list, make('div', { className: 'toolbar' }, more, save));
  limit();
}

document.querySelectorAll('[data-questions-url]').forEach(editor);
