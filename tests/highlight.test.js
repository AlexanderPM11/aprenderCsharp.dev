import { test } from 'node:test';
import assert from 'node:assert/strict';
import { highlight } from '../src/lib/highlight.js';

const plain = (html) => html.replace(/<[^>]+>/g, '').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');

test('keeps the text identical so the colours line up with what is typed', () => {
  const code = 'var a = new List<int> { 1 };\n// <b>hola & chao</b>\n\tvar s = $"x {a.Count}"; /* sin cerrar\n"abierta';
  assert.equal(plain(highlight(code)), code);
});

test('colours keywords, control words, strings, comments, numbers, types and methods', () => {
  const html = highlight('foreach (var x in lista) Console.WriteLine("hola", 42); // fin');
  for (const [kind, text] of [['ctl', 'foreach'], ['kw', 'var'], ['type', 'Console'], ['fn', 'WriteLine'], ['str', '"hola"'], ['num', '42'], ['com', '// fin']]) {
    assert.ok(html.includes(`<span class="t-${kind}">${text}</span>`), `${kind} ${text}`);
  }
});

test('words inside strings and comments are not coloured as keywords', () => {
  assert.equal(highlight('"var // no"'), '<span class="t-str">"var // no"</span>');
  assert.equal(highlight('// new class'), '<span class="t-com">// new class</span>');
});
