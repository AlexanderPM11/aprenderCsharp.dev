// Formularios de las páginas Datos y Ajustes.
import { api, toast, flash, dialog } from './admin.js';

const make = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const messageOf = (failure) => (failure.status ? failure.message : 'No hay conexión con el servidor.');
const reloadWith = (message) => { flash(message); location.reload(); };

/** Envía el formulario sin recargar; los errores se muestran en su [data-error]. */
function onSubmit(form, handler) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const error = form.querySelector('[data-error]');
    const button = form.querySelector('button[type="submit"]');
    error.textContent = '';
    button.disabled = true;
    try {
      await handler();
    } catch (failure) {
      error.textContent = messageOf(failure);
    } finally {
      button.disabled = false;
    }
  });
}

// ---------- Ajustes ----------

for (const form of document.querySelectorAll('form[data-settings]')) {
  const fields = [...form.querySelectorAll('input[name]')];
  const read = (input) => (input.type === 'checkbox' ? input.checked : input.type === 'number' ? Number(input.value) : input.value);
  // Solo se envía lo que se tocó: así no se pisa lo que otra persona cambió mientras tanto.
  const initial = new Map(fields.map((input) => [input.name, read(input)]));
  onSubmit(form, async () => {
    const values = Object.fromEntries(fields.filter((input) => read(input) !== initial.get(input.name)).map((input) => [input.name, read(input)]));
    if (!Object.keys(values).length) return toast('No hay cambios que guardar.');
    if (form.dataset.settings !== 'security') return reloadWith((await api('/api/admin/settings', { values })).message);
    const answered = await dialog({
      title: 'Cambiar la política de acceso', message: 'Afecta a quién puede entrar y registrarse.',
      phrase: 'CAMBIAR SEGURIDAD', password: true, danger: true,
      submit: (extra) => api('/api/admin/settings/security', { values, ...extra }),
    });
    if (answered) reloadWith(answered.response.message);
  });
}

// ---------- Vista previa del certificado ----------

const certificatePreview = document.querySelector('[data-certificate-preview]');
if (certificatePreview) {
  const input = (name) => document.querySelector(`[data-settings] [name="${name}"]`);
  const text = (name) => (input(name)?.value ?? '').trim();
  const checked = (name) => Boolean(input(name)?.checked);
  const updateCertificatePreview = () => {
    const accent = input('identity.accentLight')?.value ?? '';
    if (/^#[0-9a-f]{6}$/i.test(accent)) certificatePreview.style.setProperty('--cert-accent', accent);
    const showLogo = checked('certificate.showLogo') && Boolean(certificatePreview.dataset.logoUrl);
    const logo = certificatePreview.querySelector('[data-cert-logo]');
    const mark = certificatePreview.querySelector('[data-cert-mark]');
    if (logo) logo.hidden = !showLogo;
    if (mark) mark.hidden = showLogo;
    const set = (selector, value) => {
      const node = certificatePreview.querySelector(selector);
      if (node) { node.textContent = value; node.hidden = !value; }
    };
    set('[data-cert-site]', text('site.name'));
    set('[data-cert-title]', text('certificate.title'));
    set('[data-cert-intro]', text('certificate.intro'));
    set('[data-cert-completion]', text('certificate.completion'));
    set('[data-cert-signer-name]', text('certificate.signerName'));
    set('[data-cert-signer-role]', text('certificate.signerRole'));
    set('[data-cert-note]', text('certificate.note'));
    set('[data-cert-org]', text('site.organization'));
    const developerName = text('certificate.developerName');
    const developerUrl = text('certificate.developerUrl');
    const credit = certificatePreview.querySelector('[data-cert-credit]');
    const creditName = certificatePreview.querySelector('[data-cert-developer-name]');
    const creditUrl = certificatePreview.querySelector('[data-cert-developer-url]');
    if (credit) {
      credit.hidden = !developerName;
      if (developerName) {
        if (creditName) creditName.textContent = developerName;
        if (creditUrl) {
          creditUrl.textContent = ` · ${developerUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')}`;
          creditUrl.hidden = !developerUrl;
        }
        if (/^https:\/\/[^\s]+$/.test(developerUrl)) credit.href = developerUrl;
        else credit.removeAttribute('href');
      }
    }
    const signature = certificatePreview.querySelector('[data-cert-signature]');
    if (signature) signature.hidden = !text('certificate.signerName');
    const role = certificatePreview.querySelector('[data-cert-signer-role]');
    if (role) role.hidden = !text('certificate.signerName') || !text('certificate.signerRole');
  };
  for (const form of document.querySelectorAll('form[data-settings]')) {
    form.addEventListener('input', updateCertificatePreview);
    form.addEventListener('change', updateCertificatePreview);
  }
  certificatePreview.querySelector('[data-refresh-cert-pdf]')?.addEventListener('click', async () => {
    const frame = certificatePreview.querySelector('[data-certificate-pdf]');
    if (!frame) return;
    frame.src = `${frame.dataset.src}?t=${Date.now()}`;
  });
  updateCertificatePreview();
}

const logo = document.querySelector('form[data-logo]');
if (logo) {
  onSubmit(logo, async () => {
    const [file] = logo.elements.logo.files;
    const response = await fetch('/api/admin/settings/logo', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: file });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(data.error ?? 'No se pudo subir el archivo.'), { status: response.status });
    reloadWith(data.message);
  });
}

// ---------- Importar datos ----------

const toBase64 = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

/** Lista de filas señaladas (se muestran como mucho 100). */
function rows(title, list, tone) {
  if (!list.length) return '';
  const shown = list.slice(0, 100).map((item) => make('li', { textContent: `Fila ${item.row}: ${item.message}` }));
  if (list.length > 100) shown.push(make('li', { textContent: `…y ${list.length - 100} más.` }));
  return make('details', { open: tone === 'bad', className: `found ${tone}` }, make('summary', { textContent: `${title} (${list.length})` }), make('ul', {}, ...shown));
}

const importer = document.querySelector('form[data-import]');
if (importer) {
  const preview = document.querySelector('[data-preview]');
  // Si cambia el archivo o el tipo, la revisión anterior ya no vale.
  importer.addEventListener('change', () => preview.replaceChildren());
  onSubmit(importer, async () => {
    preview.replaceChildren();
    const [file] = importer.elements.file.files;
    const request = { type: importer.elements.type.value, format: file.name.split('.').pop().toLowerCase(), content: await toBase64(file) };
    const found = await api('/api/admin/datos/preview', request);
    const blocked = found.errors.length > 0 || found.create === 0;
    const go = make('button', { type: 'button', textContent: `Importar ${found.create} filas`, disabled: blocked });
    const note = found.errors.length ? 'Corrige las filas con errores y vuelve a revisar el archivo: no se importa nada a medias.'
      : found.create === 0 ? 'No hay nada nuevo que importar.' : 'Todavía no se ha guardado nada.';
    preview.append(make('div', { className: 'card' },
      make('h3', { textContent: 'Revisión del archivo' }),
      make('p', { textContent: `${found.total} filas: ${found.create} nuevas, ${found.duplicates.length} duplicadas, ${found.errors.length} con errores.` }),
      rows('Errores', found.errors, 'bad'), rows('Duplicados que se omitirán', found.duplicates, 'off'),
      rows('Advertencias', found.warnings, 'off'), rows('Se crearán (muestra)', found.sample, 'ok'),
      make('p', { className: 'muted', textContent: note }), go));
    go.addEventListener('click', async () => {
      const answered = await dialog({
        title: 'Confirmar la importación', message: `Se crearán ${found.create} registros.`,
        phrase: 'IMPORTAR', password: true, confirmLabel: 'Importar',
        submit: (extra) => api('/api/admin/datos/import', { ...request, ...extra }),
      });
      if (answered) reloadWith(answered.response.message);
    });
  });
}
