// Historial público de versiones y cambios de contenido.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHANGELOG } from '../src/server/changelog.js';

test('changelog entries are valid, ordered and linked to existing content', () => {
  assert.ok(CHANGELOG.length >= 4);
  let previous = Infinity;
  for (const entry of CHANGELOG) {
    assert.match(entry.version, /^v\d+\.\d+$/);
    assert.match(entry.date, /^\d{4}-\d{2}-\d{2}$/);
    const time = Date.parse(`${entry.date}T12:00:00Z`);
    assert.ok(Number.isFinite(time), entry.date);
    assert.ok(time <= previous, `orden descendente: ${entry.version}`);
    previous = time;
    assert.ok(entry.title && entry.summary, entry.version);
    assert.ok(Array.isArray(entry.changes) && entry.changes.length > 0, entry.version);
    for (const change of entry.changes) {
      assert.ok(change.area && change.title && change.description, `${entry.version}: cambio incompleto`);
      if (change.href) assert.match(change.href, /^\/(?!\/)/, `${entry.version}: enlace interno`);
    }
  }
  const links = CHANGELOG.flatMap((entry) => entry.changes.map((change) => change.href).filter(Boolean));
  assert.ok(links.includes('/fase-1/leccion-2'));
  assert.ok(links.includes('/fase-1/leccion-3'));
  assert.ok(links.includes('/novedades'));
});
