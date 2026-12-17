// Copias de seguridad: descarga, importación, programación y restauración con su seguimiento.
import { api, dialog, flash, toast, watchJob } from './admin.js';

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Un trabajo en curso al abrir la página (otra persona, o el planificador) se sigue igual.
const status = document.querySelector('[data-job-status]');
if (status?.dataset.watch) {
  watchJob(Number(status.dataset.watch)).then(() => location.reload()).catch(() => {});
}

// La descarga es una navegación normal: el navegador la guarda con el nombre del archivo.
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-download]');
  if (button) location.href = button.dataset.download;
});

document.querySelector('form[data-schedule]')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const body = {};
  for (const field of form.elements) {
    if (!field.name || field.disabled) continue;
    if (field.type === 'checkbox') body[field.name] = field.checked;
    else if (field.type === 'number' || field.name === 'weekday') body[field.name] = Number(field.value);
    else body[field.name] = field.value;
  }
  try {
    // Cambiar la carpeta de destino es una decisión de seguridad: frase y contraseña propia.
    const folder = form.elements.directory;
    if (folder && !folder.disabled && folder.value.trim() !== folder.defaultValue.trim()) {
      const answered = await dialog({
        title: 'Cambiar la carpeta de copias',
        message: 'Las copias nuevas se guardarán en otra carpeta del servidor. Las anteriores no se mueven.',
        confirmLabel: 'Guardar', danger: true, phrase: 'CAMBIAR SEGURIDAD', password: true,
        submit: (values) => api('/api/admin/backups/schedule', { ...body, ...values }),
      });
      if (!answered) return;
      flash(answered.response.message);
      location.reload();
      return;
    }
    const { message } = await api('/api/admin/backups/schedule', body);
    flash(message);
    location.reload();
  } catch (error) {
    toast(error.status ? error.message : 'No hay conexión con el servidor.', 'bad');
  }
});

document.querySelector('form[data-import]')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const [file] = form.elements.file.files;
  if (!file) return;
  const button = form.querySelector('button');
  button.disabled = true;
  try {
    status.replaceChildren(Object.assign(document.createElement('p'), { textContent: `Subiendo ${file.name}…`, role: 'status' }));
    const response = await fetch('/api/admin/backups/import', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: file });
    const data = await response.json().catch(() => ({ error: 'El servidor no respondió bien.' }));
    if (!response.ok) throw Object.assign(new Error(data.error), { status: response.status });
    const job = await watchJob(data.jobId);
    if (job.status === 'done') location.href = `/admin/copias/${data.id}`;
    else {
      toast(`La copia no es válida: ${job.message}`, 'bad');
      status.replaceChildren();
    }
  } catch (error) {
    status.replaceChildren();
    toast(error.status ? error.message : 'No hay conexión con el servidor.', 'bad');
  } finally {
    button.disabled = false;
  }
});

/**
 * Sigue la restauración. Durante el cambio el sitio responde 503, y al terminar las sesiones
 * están cerradas: un 401 después de un 503 significa que se restauró y hay que volver a entrar.
 */
async function followRestore(id) {
  const box = document.querySelector('[data-job-status]');
  const line = Object.assign(document.createElement('p'), { role: 'status', textContent: 'Restaurando… no cierres esta página.' });
  box.replaceChildren(line);
  let maintenance = false;
  for (;;) {
    await wait(800);
    let response;
    try {
      response = await fetch(`/api/admin/jobs/${id}`);
    } catch {
      maintenance = true; // el servidor aún no contesta
      continue;
    }
    if (response.status === 503) {
      maintenance = true;
      line.textContent = 'El sitio está en mantenimiento mientras se sustituyen los datos…';
      continue;
    }
    if (response.status === 401 && maintenance) {
      flash('Restauración completada. Vuelve a iniciar sesión.');
      location.href = '/cuenta';
      return;
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error ?? 'No se pudo seguir la tarea.');
    const { job } = data;
    if (job.status === 'failed') throw new Error(job.message);
    if (job.status === 'done') {
      flash('Restauración completada. Vuelve a iniciar sesión.');
      location.href = '/cuenta';
      return;
    }
    line.textContent = `${job.status === 'queued' ? 'En cola' : 'En curso'} · ${job.progress}%${job.message ? ` · ${job.message}` : ''}`;
  }
}

document.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-restore]');
  if (!button) return;
  button.disabled = true;
  try {
    const answered = await dialog({
      title: 'Restaurar esta copia',
      message: 'Se sustituirán TODOS los datos y archivos actuales por los de la copia. Se hará antes una copia de seguridad automática y todas las sesiones se cerrarán.',
      confirmLabel: 'Restaurar', danger: true, phrase: 'RESTAURAR', password: true,
      submit: (values) => api(button.dataset.restore, values),
    });
    if (answered) await followRestore(answered.response.jobId);
  } catch (error) {
    toast(error.status || error.message ? error.message : 'No hay conexión con el servidor.', 'bad');
    document.querySelector('[data-job-status]')?.replaceChildren();
  } finally {
    button.disabled = false;
  }
});
