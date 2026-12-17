// Comprueba las lecciones en el sitio compilado. Las evaluaciones se prueban en bank/api.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { LESSONS } from '../src/data/course.js';

const dist = new URL('../dist/client/', import.meta.url);
const count = (text, pattern) => (text.match(pattern) ?? []).length;

for (const lesson of LESSONS) {
  test(`${lesson.id} has every section (run after build)`, () => {
    const file = new URL(`${lesson.id}/index.html`, dist);
    assert.ok(existsSync(file), 'run npm run build first');
    const html = readFileSync(file, 'utf8');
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
  });
}

test('only the runnable lessons offer the editor', async () => {
  const { RUNNABLE } = await import('../src/data/runnable.js');
  assert.equal(RUNNABLE.length, 11);
  for (const lesson of LESSONS) {
    const html = readFileSync(new URL(`${lesson.id}/index.html`, dist), 'utf8');
    assert.equal(html.includes('data-playground'), RUNNABLE.includes(lesson.id), lesson.id);
    // El editor es el propio ejemplo, no una copia aparte.
    assert.equal(/<textarea id="codigo"/.test(html), RUNNABLE.includes(lesson.id), lesson.id);
  }
});

test('the big playground page exists and runnable lessons link to it', async () => {
  const { RUNNABLE } = await import('../src/data/runnable.js');
  const page = readFileSync(new URL('playground/index.html', dist), 'utf8');
  assert.match(page, /<textarea id="codigo"/);
  assert.match(page, /data-run[\s>=]/);
  assert.ok(!page.includes('class="sidebar"'), 'full width, no sidebar');
  for (const id of RUNNABLE) {
    const html = readFileSync(new URL(`${id}/index.html`, dist), 'utf8');
    // Se agranda en la misma página (ventana propia), sin abrir otra del navegador.
    assert.match(html, /<dialog[^>]*data-playground/, id);
    assert.match(html, /<button[^>]*data-open-big/, id);
    assert.match(html, /class="vs-gutter"/, id);
    assert.match(html, /class="t-(kw|type|com|str)"/, id);
  }
});

test('account page: one card with tabs, password toggle and name hint', () => {
  const html = readFileSync(new URL('cuenta/index.html', dist), 'utf8');
  assert.equal((html.match(/role="tab"/g) ?? []).length, 2);
  assert.equal((html.match(/role="tabpanel"/g) ?? []).length, 2);
  assert.equal((html.match(/data-toggle-password/g) ?? []).length, 2);
  assert.match(html, /Así saldrá en tu certificado/);
});
