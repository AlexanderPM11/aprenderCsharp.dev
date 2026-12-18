// Ajustes (S7): validación, seguridad aparte, logo verificado y certificado que los aplica.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { openDatabase } from '../src/server/db.js';
import { createSettings, saveLogo, removeLogo, brandOf, themeCss, emailAllowed, notify } from '../src/server/settings.js';
import { certificatePdf } from '../src/server/certificate-pdf.js';
import { PDFDocument, PDFName } from 'pdf-lib';

const setup = () => {
  const db = openDatabase(':memory:');
  return { db, settings: createSettings(db) };
};
// PNG de 1x1 píxel.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWVx3QAAAABJRU5ErkJggg==', 'base64');
const certificate = { name: 'Ana Pérez', code: 'CS-1111', issuedAt: 0, course: 'C#', lessons: 3, exams: 1 };

/** El texto dibujado en el PDF (pdf-lib lo guarda comprimido y en hexadecimal). */
function textOf(pdf) {
  const bytes = Buffer.from(pdf);
  let text = '';
  for (let at = bytes.indexOf('stream\n'); at >= 0; at = bytes.indexOf('stream\n', at + 1)) {
    try {
      const body = inflateSync(bytes.subarray(at + 7, bytes.indexOf('endstream', at))).toString('latin1');
      for (const [, hex] of body.matchAll(/<([0-9A-F]+)> Tj/g)) text += `${Buffer.from(hex, 'hex').toString('latin1')}\n`;
    } catch { /* no era un flujo de texto */ }
  }
  return text;
}

/** URLs de los enlaces clicables del PDF. */
async function linksOf(pdf) {
  const doc = await PDFDocument.load(pdf);
  const annots = doc.getPages()[0].node.Annots();
  const links = [];
  if (annots) {
    for (let i = 0; i < annots.size(); i++) {
      const uri = annots.lookup(i)?.lookup(PDFName.of('A'))?.lookup(PDFName.of('URI'));
      if (uri?.decodeText) links.push(uri.decodeText());
    }
  }
  return links;
}

test('an update is validated as a whole and security settings go apart', () => {
  const { db, settings } = setup();
  assert.throws(() => settings.update({ 'site.name': 'Otro', 'site.contactEmail': 'mal' }), /contactEmail/);
  assert.equal(settings.get('site.name'), 'Aprende C#');
  assert.deepEqual(settings.update({ 'site.name': ' Academia ', 'site.contactEmail': '' }), { 'site.name': ['Aprende C#', 'Academia'] });
  assert.throws(() => settings.update({ 'access.registrationOpen': false }), /seguridad/);
  assert.throws(() => settings.update({ 'site.name': 'x' }, { security: true }), /seguridad/);
  assert.throws(() => settings.update({ 'identity.logo': 'x.png' }), /no se puede/);
  assert.throws(() => settings.update({ 'no.existe': 1 }), /no existe/);
  assert.throws(() => settings.update({ 'content.seeded': false }), /no existe/);
  settings.update({ 'access.registrationOpen': false, 'access.allowedEmailDomains': 'Escuela.edu, otra.org' }, { security: true });
  assert.equal(settings.get('access.registrationOpen'), false);
  assert.equal(emailAllowed(settings, 'a@escuela.edu'), true);
  assert.equal(emailAllowed(settings, 'a@OTRA.org '), true);
  assert.equal(emailAllowed(settings, 'a@malescuela.edu'), false);
  assert.throws(() => settings.update({ 'access.allowedEmailDomains': 'no es dominio' }, { security: true }), /allowedEmailDomains/);
  db.close();
});

test('accent colours must be legible and only changes to them emit CSS', () => {
  const { db, settings } = setup();
  assert.equal(themeCss(settings), '');
  assert.throws(() => settings.update({ 'identity.accentLight': '#ffff00' }), /accentLight/);
  assert.throws(() => settings.update({ 'identity.accentDark': '#111111' }), /accentDark/);
  assert.throws(() => settings.update({ 'identity.accentLight': 'red;}</style>' }), /accentLight/);
  settings.update({ 'identity.accentLight': '#1d4ed8' });
  assert.match(themeCss(settings), /--accent: light-dark\(#1d4ed8, #5eead4\)/);
  db.close();
});

test('the logo is checked by content and size, stored in the files folder and replaced cleanly', async () => {
  const { db, settings } = setup();
  const folder = mkdtempSync(join(tmpdir(), 'curso-logo-'));
  await assert.rejects(saveLogo(folder, settings, Buffer.from('<svg onload=alert(1)>')), /PNG o JPEG/);
  await assert.rejects(saveLogo(folder, settings, Buffer.concat([PNG.subarray(0, 24), Buffer.from('rota')])), /dañad/);
  const huge = Buffer.from(PNG);
  huge.writeUInt32BE(50_000, 16);
  await assert.rejects(saveLogo(folder, settings, huge), /píxeles/);
  settings.update({ 'storage.maxLogoKB': 16 });
  await assert.rejects(saveLogo(folder, settings, Buffer.concat([PNG, Buffer.alloc(17_000)])), /16 KB/);
  assert.equal(brandOf(settings, folder).logo, null);

  const name = await saveLogo(folder, settings, PNG);
  assert.match(name, /^logo-[0-9a-f]{12}\.png$/);
  assert.deepEqual(readdirSync(folder), [name]);
  assert.equal(brandOf(settings, folder).logo.url, `/files/${name}`);
  removeLogo(folder, settings);
  assert.deepEqual(readdirSync(folder), []);
  assert.equal(brandOf(settings, folder).logo, null);
  db.close();
  rmSync(folder, { recursive: true, force: true });
});

test('the certificate PDF applies the certificate settings and the logo', async () => {
  const { db, settings } = setup();
  const folder = mkdtempSync(join(tmpdir(), 'curso-logo-'));
  const plain = await certificatePdf(certificate, 'https://x/verificar/CS-1111', brandOf(settings, folder));
  assert.match(textOf(plain), /Certificado de finalización/);
  assert.match(textOf(plain), /Desarrollado por Alexander Polanco/);
  assert.deepEqual(await linksOf(plain), ['https://github.com/AlexanderPM11']);
  assert.throws(() => settings.update({ 'certificate.developerUrl': 'javascript:alert(1)' }), /developerUrl/);
  await saveLogo(folder, settings, PNG);
  settings.update({
    'certificate.title': 'Diploma', 'certificate.intro': 'Se otorga a', 'certificate.completion': 'ha completado el programa',
    'certificate.developerName': 'Equipo Norte', 'certificate.developerUrl': 'https://github.com/escuela',
    'certificate.note': 'Nota propia', 'certificate.signerName': 'Marta Ruiz', 'certificate.signerRole': 'Dirección',
    'site.organization': 'Escuela Norte',
  });
  const custom = await certificatePdf(certificate, 'https://x/verificar/CS-1111', brandOf(settings, folder));
  const text = textOf(custom);
  for (const expected of ['Diploma', 'Se otorga a', 'ha completado el programa', 'Nota propia', 'Marta Ruiz', 'Dirección', 'Escuela Norte', 'CS-1111', 'Desarrollado por Equipo Norte', 'github.com/escuela']) assert.ok(text.includes(expected), expected);
  assert.deepEqual(await linksOf(custom), ['https://github.com/escuela']);
  assert.ok(Buffer.from(custom).includes('/Subtype /Image'));
  assert.ok(!Buffer.from(plain).includes('/Subtype /Image'));
  db.close();
  rmSync(folder, { recursive: true, force: true });
});

test('notification preferences decide whether a notice is written', () => {
  const { db, settings } = setup();
  const count = () => db.prepare('SELECT COUNT(*) AS n FROM notifications').get().n;
  notify(db, settings, 'notifications.dataImport', { title: 'Importación' });
  assert.equal(count(), 1);
  settings.update({ 'notifications.dataImport': false });
  notify(db, settings, 'notifications.dataImport', { title: 'Otra' });
  assert.equal(count(), 1);
  db.close();
});
