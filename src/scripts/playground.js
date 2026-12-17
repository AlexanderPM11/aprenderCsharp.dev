// Conecta el editor con el compilador, que vive en un Web Worker.
const LOAD_LIMIT = 120_000;
const RUN_LIMIT = 15_000;

const box = document.querySelector('[data-playground]');
const editor = box.querySelector('textarea');
const run = box.querySelector('[data-run]');
const status = box.querySelector('[data-run-status]');
const output = box.querySelector('[data-run-output]');
const result = box.querySelector('[data-run-result]');
const original = editor.value;

let worker;
let pending;
let loaded = false;
let timer;

function finish(text) {
  clearTimeout(timer);
  run.disabled = false;
  status.textContent = '';
  result.hidden = false;
  output.textContent = text || '(El programa no escribió nada.)';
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
  worker = new Worker('/playground/worker.js', { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (data.type === 'ready') {
      loaded = true;
      clearTimeout(timer);
      startTimer();
      worker.postMessage({ code: pending });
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
  if (!worker) createWorker();
  if (loaded) {
    startTimer();
    worker.postMessage({ code: editor.value });
  } else {
    pending = editor.value;
    status.textContent = 'Descargando el compilador…';
    timer = setTimeout(() => stop('No se pudo cargar el compilador. Revisa tu conexión.'), LOAD_LIMIT);
  }
});

box.querySelector('[data-restore]').addEventListener('click', () => {
  editor.value = original;
  result.hidden = true;
});

// Tab escribe espacios; con Esc antes, Tab vuelve a mover el foco.
let escaped = false;
editor.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { escaped = true; return; }
  if (event.key === 'Tab' && !event.shiftKey && !escaped) {
    event.preventDefault();
    editor.setRangeText('    ', editor.selectionStart, editor.selectionEnd, 'end');
  }
  escaped = false;
});

// Ctrl + Enter (o Cmd + Enter) ejecuta.
editor.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    if (!run.disabled) run.click();
  }
});

// Abre una ventana aparte, para moverla a otra pantalla, con el código actual.
box.querySelector('[data-open-big]')?.addEventListener('click', (event) => {
  event.preventDefault();
  const url = `/playground#code=${encodeURIComponent(editor.value)}`;
  const size = `width=${screen.availWidth},height=${screen.availHeight}`;
  if (!window.open(url, '_blank', `popup,${size}`)) location.href = url;
});
