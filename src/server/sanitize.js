// Limpia el HTML escrito en el panel. No intenta "arreglar" lo peligroso: reconstruye la salida
// solo con las etiquetas y atributos permitidos. Cualquier otro "<" sale como texto.
// Sin dependencias: la lista es corta y no admite ningún elemento de texto sin interpretar.
const words = (list) => new Set(list.toLowerCase().split(' '));

const HTML = words('p h2 h3 h4 h5 h6 ul ol li strong em b i u s code pre br hr a img figure figcaption table thead tbody tfoot tr th td caption blockquote div span dl dt dd kbd mark small sub sup details summary abbr');
const SVG = words('svg g path rect circle ellipse line polyline polygon text tspan defs marker title desc linearGradient radialGradient stop clipPath');
const VOID = words('br hr img');
// Estas se quitan con todo lo que llevan dentro.
const DROP = words('script style iframe object embed noscript noembed noframes template textarea xmp plaintext math foreignObject select');

const GLOBAL = words('class id role aria-label aria-hidden aria-describedby title tabindex lang');
const OWN = { a: words('href target rel'), img: words('src alt width height loading'), th: words('scope colspan rowspan'), td: words('colspan rowspan'), ol: words('start'), details: words('open') };
const DRAWING = words('viewBox xmlns fill fill-opacity stroke stroke-width stroke-dasharray stroke-linecap stroke-linejoin stroke-opacity opacity transform d x y dx dy x1 y1 x2 y2 cx cy r rx ry points width height font-size font-weight font-family font-style text-anchor dominant-baseline markerWidth markerHeight markerUnits refX refY orient marker-start marker-mid marker-end preserveAspectRatio offset stop-color stop-opacity gradientUnits clip-path');

const TOKEN = /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-zA-Z][\w:-]*)((?:[\s/]+[^\s"'<>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)(\s*\/?)>|<[!?/][^>]*>?/g;
const ATTRIBUTE = /([\s/]+)([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

const text = (value) => value.replaceAll('<', '&lt;');
// Solo direcciones de este sitio, anclas, http(s) y correo.
const safeAddress = (value) => /^(https?:\/\/|mailto:|#|\/(?![/\\]))/i.test(value);

function attributes(tag, list, inSvg) {
  let out = '';
  for (const [, , name, double, single, bare] of list.matchAll(ATTRIBUTE)) {
    const key = name.toLowerCase();
    const value = double ?? single ?? bare;
    if (!GLOBAL.has(key) && !OWN[tag]?.has(key) && !(inSvg && DRAWING.has(key))) continue;
    if (value === undefined) { out += ` ${name}`; continue; }
    if ((key === 'href' || key === 'src') && !safeAddress(value)) continue;
    // En un dibujo, url() solo puede apuntar a algo del mismo documento.
    if (inSvg && (value.includes('\\') || (/url\s*\(/i.test(value) && !/^url\(#[\w-]+\)$/.test(value)))) continue;
    out += ` ${name}="${value.replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}"`;
  }
  return out;
}

export function sanitize(html) {
  const source = String(html ?? '');
  const open = [];
  let out = '';
  let last = 0;
  let dropping = null;
  let svg = 0;

  const close = () => {
    const name = open.pop();
    if (name.toLowerCase() === 'svg') svg--;
    out += `</${name}>`;
  };

  for (const match of source.matchAll(TOKEN)) {
    const [token, slash, name, list, end] = match;
    if (!dropping) out += text(source.slice(last, match.index));
    last = match.index + token.length;
    if (name === undefined) continue; // comentario o declaración
    const tag = name.toLowerCase();
    if (dropping) {
      if (slash && tag === dropping) dropping = null;
      continue;
    }
    if (DROP.has(tag)) {
      if (!slash && !end.includes('/')) dropping = tag;
      continue;
    }
    if (!HTML.has(tag) && !SVG.has(tag)) continue;
    if (slash) {
      const at = open.map((n) => n.toLowerCase()).lastIndexOf(tag);
      if (at >= 0) while (open.length > at) close();
      continue;
    }
    const inSvg = svg > 0 || tag === 'svg';
    // Fuera de un dibujo no hay etiquetas de dibujo, y dentro no hay HTML.
    if (inSvg ? !SVG.has(tag) : !HTML.has(tag)) continue;
    const start = `<${name}${attributes(tag, list, inSvg)}`;
    if (end.includes('/') && inSvg) out += `${start}${end}>`;
    else if (VOID.has(tag)) out += `${start}${end}>`;
    else {
      out += `${start}>`;
      open.push(name);
      if (tag === 'svg') svg++;
    }
  }
  if (!dropping) out += text(source.slice(last));
  while (open.length) close();
  return out;
}
