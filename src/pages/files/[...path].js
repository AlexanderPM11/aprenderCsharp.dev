// Sirve las imágenes subidas (logo, imágenes de lecciones) desde la carpeta files. Son públicas.
// Solo imágenes sin código: nada de SVG ni HTML, y el nombre no puede salirse de la carpeta.
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { config } from '../../server/app.js';

const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };
const SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;

export const GET = async ({ params }) => {
  const parts = String(params.path ?? '').split('/');
  const type = TYPES[extname(parts.at(-1)).toLowerCase()];
  if (!type || !parts.every((part) => SEGMENT.test(part))) return new Response(null, { status: 404 });
  try {
    return new Response(await readFile(join(config.filesDir, ...parts)), {
      headers: { 'content-type': type, 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=300' },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
};
