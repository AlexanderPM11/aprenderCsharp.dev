// Guarda de imágenes que no son de fiar (el logo): se comprueba el PNG ANTES de que nadie lo descomprima.
// Un PNG diminuto puede inflarse a cientos de MB y bloquear el servidor varios segundos.
import { inflateSync } from 'node:zlib';
import { fail } from './errors.js';

export const MAX_SIDE = 4096;
// Un PNG RGBA de 8 bits de 4096 x 4096 son unos 67 MB: ese es el techo de lo que se infla.
export const MAX_INFLATED = 80 * 1024 * 1024;

const SIGNATURE = Buffer.from('\x89PNG\r\n\x1a\n', 'latin1');
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const DEPTHS = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] };
const ADAM7 = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]];
const BAD = 'La imagen PNG está dañada o no es coherente.';

/** Bytes que ocupan los datos ya descomprimidos, según la cabecera. */
function inflatedSize(width, height, bitsPerPixel, interlace) {
  const rows = (w, h) => (w > 0 && h > 0 ? h * (1 + Math.ceil((w * bitsPerPixel) / 8)) : 0);
  if (!interlace) return rows(width, height);
  return ADAM7.reduce((total, [x, y, dx, dy]) => total + rows(Math.ceil((width - x) / dx), Math.ceil((height - y) / dy)), 0);
}

/**
 * Valida un PNG sin fiarse de él: tamaño máximo, cabecera coherente y datos que se descomprimen
 * exactamente al tamaño que dice la cabecera, con un tope de salida (nunca sin límite).
 * Devuelve { width, height } o falla con 400.
 */
export function checkPng(bytes) {
  if (bytes.length < 33 || !bytes.subarray(0, 8).equals(SIGNATURE)) fail(400, BAD);
  let at = 8;
  let header = null;
  const data = [];
  while (at + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(at);
    const type = bytes.toString('latin1', at + 4, at + 8);
    if (length > bytes.length - at - 12) fail(400, BAD);
    const body = bytes.subarray(at + 8, at + 8 + length);
    if (!header) {
      if (type !== 'IHDR' || length !== 13) fail(400, BAD);
      header = {
        width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], colorType: body[9], interlace: body[12],
      };
      if (!header.width || !header.height || header.width > MAX_SIDE || header.height > MAX_SIDE) {
        fail(400, `El logo debe medir como mucho ${MAX_SIDE} píxeles por lado.`);
      }
      if (!DEPTHS[header.colorType]?.includes(header.depth) || body[10] !== 0 || body[11] !== 0 || header.interlace > 1) fail(400, BAD);
    } else if (type === 'IDAT') data.push(body);
    else if (type === 'IEND') break;
    at += 12 + length;
  }
  if (!header || !data.length) fail(400, BAD);

  const expected = inflatedSize(header.width, header.height, CHANNELS[header.colorType] * header.depth, header.interlace);
  if (expected > MAX_INFLATED) fail(400, 'La imagen ocuparía demasiada memoria al abrirla: usa un logo más pequeño.');
  let raw;
  try {
    // El tope de salida corta la bomba: nunca se produce más de lo que la cabecera anuncia (+1 para detectarlo).
    raw = inflateSync(Buffer.concat(data), { maxOutputLength: expected + 1 });
  } catch {
    fail(400, 'La imagen PNG está dañada o declara más datos de los que su cabecera permite.');
  }
  if (raw.length !== expected) fail(400, BAD);
  return { width: header.width, height: header.height };
}
