// Comprueba las lecciones tal como las sirve el sitio compilado. Las evaluaciones se prueban en bank/api.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS } from './helpers/seed.js';
import { startServer } from './helpers/server.js';

const RUNNABLE = LESSONS.filter((l) => l.runnable).map((l) => l.id);
let server;
before(async () => { server = await startServer(4498); });
after(() => server?.stop());
const page = async (path) => {
  const response = await server.call(path);
  assert.equal(response.status, 200, `${path} (run npm run build first)`);
  return response.text;
};
const count = (text, pattern) => (text.match(pattern) ?? []).length;

for (const lesson of LESSONS) {
  test(`${lesson.id} has every section (run after build)`, async () => {
    const html = await page(lesson.path);
    assert.ok(!html.includes('en preparación'), 'missing content');
    const objectives = html.split('Qué vas a aprender</h2>')[1]?.split('</ul>')[0] ?? '';
    assert.equal(count(objectives, /<li[\s>]/g), 3, 'objectives');
    for (const heading of ['Explicación', 'Analogía de la vida diaria', 'Definición técnica', 'Ejemplo de código', 'Cuidado:', 'Para completar esta lección']) {
      assert.ok(html.includes(`${heading}</h2>`), heading);
    }
    const explanation = html.split('Explicación</h2>')[1].split('Analogía de la vida diaria</h2>')[0];
    const figures = explanation.match(/<figure class="diagram"[\s\S]*?<\/figure>/g) ?? [];
    assert.ok(figures.length >= 2, `explanation needs 2 diagrams, has ${figures.length}`);
    for (const figure of figures) {
      assert.match(figure, /<svg[^>]*aria-label="[^"]+"/, 'diagram description');
      assert.match(figure, /<figcaption/, 'diagram caption');
    }
    const code = (html.match(/<textarea id="codigo"[^>]*>([\s\S]*?)<\/textarea>/)
      ?? html.match(/id="codigo"[^>]*><pre[^>]*><code[^>]*>([\s\S]*?)<\/code>/))?.[1].trimEnd();
    assert.ok(code, 'code');
    assert.ok(code.split('\n').length <= 25, `code has ${code.split('\n').length} lines`);
    assert.match(html, /data-complete[^>]*disabled/, 'locked until the server says so');
    assert.ok(!html.includes('data-answer'), 'answers must not be in the page');
    assert.match(html, /class="lesson-meta"/, 'lesson creation and update dates');
    assert.match(html, /Creado el <time datetime="\d{4}-\d{2}-\d{2}">\d{1,2} de [^<]+ de \d{4}<\/time>/, 'creation date');
    assert.match(html, /Última actualización: <time datetime="\d{4}-\d{2}-\d{2}">\d{1,2} de [^<]+ de \d{4}<\/time>/, 'updated date');
    assert.match(html, /href="\/novedades"/, 'changelog link');
  });
}

test('only the runnable lessons offer the editor', async () => {
  assert.equal(RUNNABLE.length, 22);
  for (const lesson of LESSONS) {
    const html = await page(lesson.path);
    assert.equal(html.includes('data-playground'), RUNNABLE.includes(lesson.id), lesson.id);
    // El editor es el propio ejemplo, no una copia aparte.
    assert.equal(/<textarea id="codigo"/.test(html), RUNNABLE.includes(lesson.id), lesson.id);
  }
});

test('novedades page shows the content changelog and is linked from the footer', async () => {
  const html = await page('/novedades');
  assert.match(html, /<h1>Novedades del curso<\/h1>/);
  for (const expected of ['Historial de cambios', 'Lección 3 ampliada', '/fase-1/leccion-3', '/fase-1/leccion-2', 'v1.4', 'v1.0']) {
    assert.ok(html.includes(expected), expected);
  }
  const home = await page('/');
  assert.match(home, /<a href="\/novedades">Novedades<\/a>/);
});

test('the big playground page exists and runnable lessons link to it', async () => {
  const big = await page('/playground');
  assert.match(big, /<textarea id="codigo"/);
  assert.match(big, /data-run[\s>=]/);
  assert.match(big, /data-run-input/);
  assert.match(big, /Entrada de consola/);
  assert.match(big, /data-asset-version="v\d+\.\d+"/);
  assert.ok(!big.includes('class="sidebar"'), 'full width, no sidebar');
  const worker = await page('/playground/worker.js');
  assert.match(worker, /Runner\.Run\(data\.code, data\.input \?\? ''\)/);
  assert.match(worker, /searchParams\.get\('v'\)/);
  assert.match(worker, /_framework\/dotnet\.js\$\{query\}/);
  for (const id of RUNNABLE) {
    const html = await page(`/${id}`);
    // Se agranda en la misma página (ventana propia), sin abrir otra del navegador.
    assert.match(html, /<dialog[^>]*data-playground/, id);
    assert.match(html, /data-run-input/, id);
    assert.match(html, /<button[^>]*data-open-big/, id);
    assert.match(html, /class="vs-gutter"/, id);
    assert.match(html, /class="t-(kw|type|com|str)"/, id);
  }
});

test('account page: one card with tabs, password toggle and name hint', async () => {
  const html = await page('/cuenta');
  assert.equal((html.match(/role="tab"/g) ?? []).length, 2);
  assert.equal((html.match(/role="tabpanel"/g) ?? []).length, 2);
  assert.equal((html.match(/data-toggle-password/g) ?? []).length, 4);
  assert.match(html, /Así saldrá en tu certificado/);
});
