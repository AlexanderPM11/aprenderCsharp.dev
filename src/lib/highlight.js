// Coloreado sencillo de C#. Solo envuelve trozos en <span>: el texto no cambia,
// así las letras de colores quedan justo debajo de las que se escriben.
const words = (list) => new Set(list.split(' '));
const CONTROL = words('if else for foreach while do switch case break continue return throw try catch finally await yield goto in');
const KEYWORDS = words('var new class struct record interface enum namespace using public private protected internal static readonly const abstract virtual override sealed partial async void int long double float decimal bool string char byte object true false null this base is as not and or when with get set init value out ref params where delegate event lock default typeof nameof');

const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// Orden: comentarios, textos, números y palabras.
const TOKEN = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|([$@]*"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(\b\d[\d_]*(?:\.\d+)?[mMfFdDlL]?\b)|([\p{L}_][\p{L}\p{N}_]*)/gu;

export function highlight(code) {
  let html = '';
  let last = 0;
  for (const match of code.matchAll(TOKEN)) {
    const [text, comment, string, number, word] = match;
    let kind = comment ? 'com' : string ? 'str' : number ? 'num' : null;
    if (word) {
      if (CONTROL.has(word)) kind = 'ctl';
      else if (KEYWORDS.has(word)) kind = 'kw';
      else if (/^\s*(<[\w, ?]*>)?\s*\(/.test(code.slice(match.index + word.length))) {
        // Tras "new" o "record", lo que lleva paréntesis es un tipo, no un método.
        kind = /\b(new|record|class)\s+$/.test(code.slice(0, match.index)) ? 'type' : 'fn';
      } else if (/^\p{Lu}/u.test(word)) kind = 'type';
    }
    html += escape(code.slice(last, match.index));
    html += kind ? `<span class="t-${kind}">${escape(text)}</span>` : escape(text);
    last = match.index + text.length;
  }
  return html + escape(code.slice(last));
}
