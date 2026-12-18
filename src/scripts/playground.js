// Conecta el editor con el compilador, que vive en un Web Worker.
import { highlight } from '../lib/highlight.js';

const LOAD_LIMIT = 120_000;
const RUN_LIMIT = 15_000;

const box = document.querySelector('[data-playground]');
const assetVersion = box.dataset.assetVersion ?? 'dev';
const $ = (selector) => box.querySelector(selector);
const editor = $('textarea');
const colors = $('.vs-colors code');
const gutter = $('.vs-gutter');
const run = $('[data-run]');
const status = $('[data-run-status]');
const output = $('[data-run-output]');
const result = $('[data-run-result]');
const hint = $('[data-run-hint]');
const input = $('[data-run-input]');
const original = editor.value;

let worker;
let pending;
let loaded = false;
let timer;

/* ---------- Editor: colores, números de línea y cursor ---------- */

function render(errorLines = []) {
  colors.innerHTML = `${highlight(editor.value)}\n`;
  gutter.replaceChildren(...editor.value.split('\n').map((_, i) => {
    const line = document.createElement('span');
    line.textContent = `${i + 1}\n`;
    if (errorLines.includes(i + 1)) line.className = 'vs-error-line';
    return line;
  }));
}

function cursor() {
  const before = editor.value.slice(0, editor.selectionStart).split('\n');
  $('[data-cursor]').textContent = `Ln ${before.length}, Col ${before.at(-1).length + 1}`;
}

function insert(text) {
  editor.setRangeText(text, editor.selectionStart, editor.selectionEnd, 'end');
  render();
  cursor();
}

editor.addEventListener('input', () => { render(); cursor(); });
for (const type of ['keyup', 'click', 'focus']) editor.addEventListener(type, cursor);
// El que se desplaza es el contenedor, no la caja de texto.
editor.addEventListener('scroll', () => { editor.scrollTop = 0; editor.scrollLeft = 0; });

// Tab escribe espacios; con Esc antes, Tab vuelve a mover el foco.
let escaped = false;
editor.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { escaped = true; return; }
  if (event.key === 'Tab' && !event.shiftKey && !escaped) {
    event.preventDefault();
    insert('    ');
  } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    if (!run.disabled) run.click();
  } else if (event.key === 'Enter') {
    // Mantiene la sangría de la línea y añade una más después de "{".
    event.preventDefault();
    const line = editor.value.slice(0, editor.selectionStart).split('\n').at(-1);
    insert(`\n${line.match(/^\s*/)[0]}${line.trimEnd().endsWith('{') ? '    ' : ''}`);
  }
  escaped = false;
});

/* ---------- Ejecución ---------- */

function finish(text) {
  clearTimeout(timer);
  run.disabled = false;
  status.textContent = '';
  result.hidden = false;
  hint.hidden = true;
  output.textContent = text || '(El programa no escribió nada.)';
  const failed = /^(No compila|El programa falló|No se pudo|Tardó demasiado)|\nEl programa falló/.test(text);
  output.className = failed ? 'vs-failed' : '';
  render([...text.matchAll(/^Línea (\d+):/gm)].map((match) => Number(match[1])));
}

// Cierra el compilador; el próximo "Ejecutar" crea uno limpio.
function stop(message) {
  worker?.terminate();
  worker = undefined;
  loaded = false;
  finish(message);
}

function startTimer() {
  status.textContent = 'Ejecutando…';
  timer = setTimeout(() => stop('Tardó demasiado y se detuvo. ¿Hay un bucle que nunca termina?'), RUN_LIMIT);
}

function createWorker() {
  worker = new Worker(`/playground/worker.js?v=${encodeURIComponent(assetVersion)}`, { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (data.type === 'ready') {
      loaded = true;
      clearTimeout(timer);
      startTimer();
      worker.postMessage(pending);
    } else if (data.type === 'result') {
      finish(data.text);
    } else {
      stop('No se pudo cargar el compilador. Genéralo con: npm run build:playground');
    }
  };
  worker.onerror = () => stop('No se pudo cargar el compilador.');
}

run.addEventListener('click', () => {
  run.disabled = true;
  result.hidden = true;
  hint.hidden = true;
  if (!worker) createWorker();
  if (loaded) {
    startTimer();
    worker.postMessage({ code: editor.value, input: input?.value ?? '' });
  } else {
    pending = { code: editor.value, input: input?.value ?? '' };
    status.textContent = 'Descargando el compilador…';
    timer = setTimeout(() => stop('No se pudo cargar el compilador. Revisa tu conexión.'), LOAD_LIMIT);
  }
});

$('[data-restore]').addEventListener('click', () => {
  editor.value = original;
  result.hidden = true;
  hint.hidden = false;
  render();
  cursor();
});

/* ---------- Ventana ampliada (misma página) ---------- */

const openBig = $('[data-open-big]');
const closeBig = $('[data-close-big]');

openBig?.addEventListener('click', () => {
  box.close();
  box.showModal(); // ventana sobre la página: Esc la cierra
  openBig.hidden = true;
  closeBig.hidden = false;
  editor.focus();
});

closeBig?.addEventListener('click', () => box.close());

box.addEventListener('close', () => {
  // El aviso de cierre llega con retraso: si ya se reabrió como ventana, no hacer nada.
  if (box.open) return;
  box.show(); // vuelve a su sitio dentro de la lección
  openBig.hidden = false;
  closeBig.hidden = true;
  openBig.focus({ preventScroll: true });
  box.scrollIntoView({ block: 'nearest' });
});

render();
