// El logo nunca se descomprime sin límite: una "bomba" PNG se rechaza antes de inflarla.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crc32, deflateSync } from 'node:zlib';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../src/server/db.js';
import { createSettings, saveLogo, brandOf } from '../src/server/settings.js';
import { certificatePdf } from '../src/server/certificate-pdf.js';
import { checkPng } from '../src/server/image-guard.js';

const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), 8 + data.length);
  return out;
};
const SIGNATURE = Buffer.from('\x89PNG\r\n\x1a\n', 'latin1');

/** Un PNG con las dimensiones y datos dados (rgba 8 bits, sin entrelazar salvo que se pida). */
function png(width, height, raw, { colorType = 6, depth = 8, interlace = 0 } = {}) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([depth, colorType, 0, 0, interlace], 8);
  return Buffer.concat([SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const honest = (width, height) => png(width, height, Buffer.alloc(height * (1 + width * 4), 0x7f));

test('an ordinary PNG passes the guard', () => {
  assert.deepEqual(checkPng(honest(40, 20)), { width: 40, height: 20 });
});

test('dimensions beyond the cap are refused from the header alone', () => {
  const huge = png(30_000, 30_000, Buffer.alloc(10));
  assert.throws(() => checkPng(huge), (error) => error.status === 400 && /píxeles/.test(error.message));
});

test('a tiny PNG that inflates to hundreds of MB is refused quickly and without inflating it', () => {
  // Cabecera honesta (1000x1000) pero 300 MB de datos: comprimido ocupa unos 300 KB.
  const bomb = png(1000, 1000, Buffer.alloc(300 * 1024 * 1024));
  assert.ok(bomb.length < 1024 * 1024);
  const started = performance.now();
  assert.throws(() => checkPng(bomb), (error) => error.status === 400);
  assert.ok(performance.now() - started < 1500, 'tardó demasiado');
});

test('truncated or inconsistent PNGs are refused', () => {
  assert.throws(() => checkPng(honest(40, 20).subarray(0, 40)), (error) => error.status === 400);
  const short = png(40, 20, Buffer.alloc(10));
  assert.throws(() => checkPng(short), (error) => error.status === 400);
});

test('interlaced and palette PNGs size up correctly', () => {
  // Adam7 8x8 en escala de grises de 8 bits: 1+1+... bytes por pasada.
  const passes = [[1, 1], [1, 1], [2, 1], [2, 2], [4, 2], [4, 4], [8, 4]];
  assert.ok(passes.length === 7);
  const raw = Buffer.alloc(1 * (1 + 1) + 1 * (1 + 1) + 1 * (1 + 2) + 2 * (1 + 2) + 2 * (1 + 4) + 4 * (1 + 4) + 4 * (1 + 8));
  assert.deepEqual(checkPng(png(8, 8, raw, { colorType: 0, interlace: 1 })), { width: 8, height: 8 });
  assert.deepEqual(checkPng(png(10, 10, Buffer.alloc(10 * (1 + 5)), { colorType: 3, depth: 4 })), { width: 10, height: 10 });
});

test('saveLogo refuses the bomb; the PDF skips a stored one without stalling', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'curso-logo-'));
  try {
    const db = openDatabase(':memory:');
    const settings = createSettings(db);
    settings.set('storage.maxLogoKB', 2048);
    const bomb = png(1000, 1000, Buffer.alloc(300 * 1024 * 1024));
    const started = performance.now();
    await assert.rejects(() => saveLogo(folder, settings, bomb), (error) => error.status === 400);
    assert.ok(performance.now() - started < 2000);
    // Un logo válido sigue funcionando.
    const name = await saveLogo(folder, settings, honest(120, 40));
    assert.match(name, /^logo-[0-9a-f]{12}\.png$/);

    // Algo ya guardado (de antes de la guarda, o puesto a mano) tampoco se infla.
    writeFileSync(join(folder, name), bomb);
    const brand = brandOf(settings, folder);
    assert.equal(brand.logo, null);
    const pdf = await certificatePdf({ name: 'Ana', code: 'CS-X', issuedAt: 1, course: 'C', lessons: 1, exams: 1 }, 'https://x.example',
      { ...brand, showLogo: true, logo: { type: 'png', bytes: bomb } });
    assert.ok(pdf.length > 1000);
    assert.ok(performance.now() - started < 4000);

    writeFileSync(join(folder, name), honest(120, 40));
    assert.equal(brandOf(settings, folder).logo.type, 'png');
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
