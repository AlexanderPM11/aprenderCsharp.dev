// Comprueba el sitio compilado: arranca un servidor sobre una base temporal (recién sembrada),
// recorre los enlaces internos desde la portada y revisa rutas, títulos y orden del índice.
import { PHASES, LESSONS } from '../tests/helpers/seed.js';
import { startServer } from '../tests/helpers/server.js';

const server = await startServer(4497);
const errors = [];
const pages = new Map();
let assets = 0;
try {
  const queue = ['/', ...LESSONS.map((l) => l.path), ...PHASES.map((p) => p.examPath)];
  const seen = new Set(queue);
  for (const path of queue) {
    const response = await server.call(path);
    // Sin sesión, el panel redirige a la cuenta: es lo correcto.
    if (path === '/admin' && response.status === 302 && response.location?.startsWith('/cuenta')) continue;
    if (response.status !== 200) {
      errors.push(`enlace roto ${path} (${response.status})`);
      continue;
    }
    if (!response.type.includes('html')) { assets++; continue; }
    pages.set(path, response.text);
    for (const [, href] of response.text.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
      const target = href.replace(/(?<=.)\/$/, '');
      if (!target.startsWith('/api/') && !seen.has(target)) {
        seen.add(target);
        queue.push(target);
      }
    }
  }

  const expected = PHASES.flatMap((p) => [...p.lessons.map((l) => l.path), p.examPath]);
  const found = [...(pages.get('/') ?? '').matchAll(/<ol[^>]*data-index[^>]*>([\s\S]*?)<\/ol>/g)]
    .flatMap(([, list]) => [...list.matchAll(/href="([^"]+)"/g)].map((m) => m[1]));
  if (found.join() !== expected.join()) errors.push('El orden del índice no coincide con el temario');

  const escape = (text) => text.replaceAll('&', '&amp;');
  for (const lesson of LESSONS) {
    if (!pages.get(lesson.path)?.includes(`<h1>${escape(lesson.title)}</h1>`)) errors.push(`Título distinto en ${lesson.path}`);
  }
} finally {
  await server.stop();
}

if (errors.length) {
  console.error(errors.slice(0, 20).join('\n'));
  process.exit(1);
}
console.log(`OK: ${pages.size} páginas, ${assets} recursos, ${LESSONS.length} lecciones, ${PHASES.length} exámenes, sin enlaces rotos.`);