// Comprueba el sitio compilado: enlaces internos, rutas, títulos y orden del índice.
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { PHASES, LESSONS } from '../src/data/course.js';

const dist = new URL('../dist/client/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const pages = readdirSync(dist, { recursive: true }).filter((f) => f.endsWith('.html'));
const errors = [];
const exists = (path) => {
  const file = join(dist, decodeURIComponent(path));
  return existsSync(join(file, 'index.html')) || (existsSync(file) && statSync(file).isFile());
};
const read = (path) => readFileSync(join(dist, path, 'index.html'), 'utf8');

for (const page of pages) {
  const html = readFileSync(join(dist, page), 'utf8');
  for (const [, href] of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
    if (!href.startsWith('/api/') && !exists(href)) errors.push(`${page}: enlace roto ${href}`);
  }
}

const expected = PHASES.flatMap((p) => [...p.lessons.map((l) => l.path), p.examPath]);
const found = [...read('').matchAll(/<ol[^>]*data-index[^>]*>([\s\S]*?)<\/ol>/g)]
  .flatMap(([, list]) => [...list.matchAll(/href="([^"]+)"/g)].map((m) => m[1]));
if (found.join() !== expected.join()) errors.push('El orden del índice no coincide con el temario');

const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('#', '#');
for (const lesson of LESSONS) {
  if (!exists(lesson.path)) errors.push(`Falta la ruta ${lesson.path}`);
  else if (!read(lesson.path).includes(`<h1>${escape(lesson.title)}</h1>`)) errors.push(`Título distinto en ${lesson.path}`);
}

if (errors.length) {
  console.error(errors.slice(0, 20).join('\n'));
  process.exit(1);
}
console.log(`OK: ${pages.length} páginas, ${LESSONS.length} lecciones, ${PHASES.length} exámenes, sin enlaces rotos.`);
