// Dibuja las preguntas que entrega el servidor y devuelve las respuestas para que él califique.
import { api, setProgress } from './session.js';

const make = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const option = (type, name, value, text) => make('label', {}, make('input', { type, name, value }), text);

/** Devuelve [elemento, función que lee la respuesta (undefined si falta)]. */
function field(item, i, name) {
  const box = make('fieldset', {}, make('legend', { textContent: `Pregunta ${i + 1}` }));
  if (item.scenario) box.append(make('p', { className: 'scenario', textContent: item.scenario }));
  box.append(make('p', { className: 'question', textContent: item.q }));
  if (item.code) box.append(make('pre', { tabIndex: 0 }, make('code', { textContent: item.code })));
  const checked = (group) => box.querySelector(`input[name="${group}"]:checked`);

  if (item.type === 'output' || item.type === 'problem' || item.type === 'code') {
    if (item.type === 'code' && item.starter) box.append(make('pre', { tabIndex: 0 }, make('code', { textContent: item.starter })));
    const input = make('textarea', {
      rows: item.type === 'code' ? 6 : item.type === 'problem' ? 3 : 5,
      spellcheck: false,
    });
    input.setAttribute('aria-label', item.type === 'problem' ? 'Tu respuesta al problema' : item.type === 'code' ? 'Tu solución en C#' : 'Tu respuesta: la salida del programa');
    box.append(input);
    return [box, () => input.value.trim() || undefined];
  }
  if (item.type === 'order') {
    box.append(make('p', { className: 'muted', textContent: 'Usa las flechas para ordenar.' }));
    const list = make('ol', { className: 'order' });
    item.lines.forEach((line, position) => {
      const row = make('li', {}, make('code', { textContent: line }));
      row.dataset.position = position;
      for (const [label, text, step] of [['Subir', '↑', -1], ['Bajar', '↓', 1]]) {
        const button = make('button', { type: 'button', className: 'secondary', textContent: text });
        button.setAttribute('aria-label', `${label}: ${line}`);
        button.addEventListener('click', () => {
          const other = step < 0 ? row.previousElementSibling : row.nextElementSibling;
          if (other) other[step < 0 ? 'before' : 'after'](row);
          button.focus();
        });
        row.append(button);
      }
      list.append(row);
    });
    box.append(list);
    return [box, () => [...list.children].map((row) => Number(row.dataset.position))];
  }
  if (item.type === 'multi') {
    box.append(make('p', { className: 'muted', textContent: 'Marca todas las correctas.' }));
    item.options.forEach((text, value) => box.append(option('checkbox', name, value, text)));
    return [box, () => {
      const picked = [...box.querySelectorAll('input:checked')].map((input) => Number(input.value));
      return picked.length ? picked : undefined;
    }];
  }
  if (item.type === 'truefalse') {
    box.append(option('radio', name, 'true', 'Verdadero'), option('radio', name, 'false', 'Falso'));
    box.append(make('p', { className: 'muted', textContent: '¿Por qué? Elige la justificación.' }));
    item.reasons.forEach((text, value) => box.append(option('radio', `${name}-r`, value, text)));
    return [box, () => {
      const value = checked(name);
      const reason = checked(`${name}-r`);
      return value && reason ? { value: value.value === 'true', reason: Number(reason.value) } : undefined;
    }];
  }
  item.options.forEach((text, value) => box.append(option('radio', name, value, text)));
  return [box, () => (checked(name) ? Number(checked(name).value) : undefined)];
}

/** Pide un intento nuevo y lo muestra dentro de container. */
export async function startAssessment(container, kind, target) {
  const message = make('p', { className: 'result' });
  message.setAttribute('role', 'status');
  container.replaceChildren(message);
  let attempt;
  try {
    attempt = await api('/api/attempts', { kind, target });
  } catch (error) {
    message.textContent = error.message;
    return;
  }
  const form = make('form');
  const fields = attempt.questions.map((item, i) => field(item, i, `${kind}-${i}`));
  const send = make('button', { type: 'submit', textContent: 'Enviar respuestas' });
  form.append(...fields.map(([box]) => box), make('div', { className: 'actions' }, send), message);
  container.replaceChildren(form);
  form.querySelector('input, textarea, button')?.focus({ preventScroll: true });
  container.scrollIntoView({ block: 'start' });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const answers = fields.map(([, read]) => read());
    if (answers.includes(undefined)) {
      message.textContent = 'Responde todas las preguntas antes de enviar.';
      return;
    }
    send.disabled = true;
    try {
      const { score, passed, minimum, results, progress } = await api(`/api/attempts/${attempt.attemptId}`, { answers });
      (results ?? []).forEach((result, i) => {
        fields[i][0].append(make('p', {
          className: `feedback ${result.ok ? 'ok' : 'bad'}`,
          textContent: `${result.ok ? '✓ Correcto.' : '✗ Incorrecto.'} ${result.why ?? ''}`,
        }));
      });
      form.querySelectorAll('input, textarea, .order button').forEach((input) => { input.disabled = true; });
      const practice = kind === 'review';
      message.textContent = practice
        ? `Repaso completado: ${score}% de aciertos. Revisa la explicación de cada pregunta para reforzar lo que falló.`
        : passed
          ? `Aprobado con ${score}%.`
          : `Sacaste ${score}%. Necesitas ${minimum}%. No se indica cuáles fallaste: repasa la lección y vuelve a intentarlo.`;
      const again = make('button', { type: 'button', className: 'secondary', textContent: practice ? 'Hacer otro repaso' : passed ? 'Practicar de nuevo' : 'Nuevo intento' });
      again.addEventListener('click', () => startAssessment(container, kind, target));
      send.replaceWith(again);
      setProgress(progress);
    } catch (error) {
      message.textContent = error.message;
      send.disabled = false;
    }
  });
}
