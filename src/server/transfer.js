// Exportar e importar DATOS (hojas de cálculo y JSON). No es un respaldo: no lleva contraseñas,
// contenido ni archivos, y no sirve para reconstruir la plataforma (eso es Respaldos).
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { transaction } from './db.js';
import { fail } from './errors.js';

export const FORMATS = {
  csv: 'text/csv; charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  json: 'application/json; charset=utf-8',
};
export const MAX_ROWS = 5000;

const ROLE_LABELS = { student: 'estudiante', admin: 'administrador', superadmin: 'superadministrador' };
const STATUS_LABELS = { active: 'activa', inactive: 'inactiva', suspended: 'suspendida' };
const KIND_LABELS = { quiz: 'cuestionario', exercise: 'ejercicio', exam: 'examen' };
const iso = (at) => (at ? new Date(at).toISOString() : '');

// Cada columna es [clave, título]. Las consultas nombran sus columnas: nunca SELECT *.
export const DATASETS = {
  users: {
    label: 'Usuarios', file: 'usuarios',
    columns: [['id', 'Id'], ['nombre', 'Nombre'], ['correo', 'Correo'], ['rol', 'Rol'], ['estado', 'Estado'], ['registro', 'Registro'], ['ultimo_acceso', 'Último acceso'], ['lecciones', 'Lecciones completadas']],
    rows: (db) => db.prepare(`SELECT u.id, u.name, u.email, u.role, u.status, u.created_at, u.last_login_at,
      (SELECT COUNT(*) FROM completions c WHERE c.user_id = u.id) AS done FROM users u ORDER BY u.id`).all()
      .map((r) => [r.id, r.name, r.email, ROLE_LABELS[r.role], STATUS_LABELS[r.status], iso(r.created_at), iso(r.last_login_at), r.done]),
  },
  courses: {
    label: 'Cursos', file: 'cursos',
    columns: [['id', 'Id'], ['identificador', 'Identificador'], ['titulo', 'Título'], ['estado', 'Estado'], ['modulos', 'Módulos'], ['lecciones', 'Lecciones'], ['publicadas', 'Lecciones publicadas'], ['certificados', 'Certificados vigentes']],
    rows: (db) => db.prepare(`SELECT c.id, c.slug, c.title, c.status,
      (SELECT COUNT(*) FROM modules m WHERE m.course_id = c.id) AS modules,
      (SELECT COUNT(*) FROM lessons l JOIN modules m ON m.id = l.module_id WHERE m.course_id = c.id) AS lessons,
      (SELECT COUNT(*) FROM lessons l JOIN modules m ON m.id = l.module_id WHERE m.course_id = c.id AND l.status = 'published') AS published,
      (SELECT COUNT(*) FROM certificates x WHERE x.course_id = c.id AND x.revoked_at IS NULL) AS certificates
      FROM courses c ORDER BY c.position, c.id`).all()
      .map((r) => [r.id, r.slug, r.title, { draft: 'borrador', published: 'publicado', archived: 'archivado' }[r.status], r.modules, r.lessons, r.published, r.certificates]),
  },
  enrollments: {
    label: 'Inscripciones', file: 'inscripciones',
    columns: [['correo', 'Correo'], ['nombre', 'Nombre'], ['curso', 'Curso'], ['primera_actividad', 'Primera actividad'], ['ultima_actividad', 'Última actividad'], ['lecciones', 'Lecciones completadas'], ['total', 'Lecciones publicadas'], ['certificado', 'Certificado']],
    // Inscripción = una cuenta con cualquier actividad en un curso.
    rows: (db) => db.prepare(`WITH activity AS (
        SELECT c.user_id, m.course_id, c.completed_at AS at, c.lesson_id AS done
          FROM completions c JOIN lessons l ON l.key = c.lesson_id JOIN modules m ON m.id = l.module_id
        UNION ALL
        SELECT a.user_id, m.course_id, a.created_at, NULL
          FROM attempts a JOIN lessons l ON l.key = a.target AND a.kind <> 'exam' JOIN modules m ON m.id = l.module_id
        UNION ALL
        SELECT a.user_id, m.course_id, a.created_at, NULL
          FROM attempts a JOIN modules m ON m.exam_key = a.target AND a.kind = 'exam')
      SELECT u.email, u.name, k.title, MIN(x.at) AS first, MAX(x.at) AS last, COUNT(DISTINCT x.done) AS done,
        (SELECT COUNT(*) FROM lessons l JOIN modules m ON m.id = l.module_id WHERE m.course_id = k.id AND l.status = 'published') AS total,
        (SELECT code FROM certificates z WHERE z.user_id = u.id AND z.course_id = k.id AND z.revoked_at IS NULL) AS code
      FROM activity x JOIN users u ON u.id = x.user_id JOIN courses k ON k.id = x.course_id
      GROUP BY u.id, k.id ORDER BY u.email, k.position`).all()
      .map((r) => [r.email, r.name, r.title, iso(r.first), iso(r.last), r.done, r.total, r.code ?? '']),
  },
  progress: {
    label: 'Avance académico', file: 'avance',
    columns: [['correo', 'Correo'], ['nombre', 'Nombre'], ['curso', 'Curso'], ['modulo', 'Módulo'], ['leccion', 'Lección'], ['titulo', 'Título'], ['completada', 'Completada']],
    rows: (db) => db.prepare(`SELECT u.email, u.name, k.title AS course, m.title AS module, c.lesson_id, l.title, c.completed_at
      FROM completions c JOIN users u ON u.id = c.user_id
      LEFT JOIN lessons l ON l.key = c.lesson_id LEFT JOIN modules m ON m.id = l.module_id LEFT JOIN courses k ON k.id = m.course_id
      ORDER BY u.email, c.completed_at`).all()
      .map((r) => [r.email, r.name, r.course ?? '', r.module ?? '', r.lesson_id, r.title ?? '(lección eliminada)', iso(r.completed_at)]),
  },
  results: {
    label: 'Resultados de evaluaciones', file: 'resultados',
    columns: [['correo', 'Correo'], ['nombre', 'Nombre'], ['tipo', 'Tipo'], ['objetivo', 'Evaluación'], ['titulo', 'Título'], ['nota', 'Nota'], ['aprobado', 'Aprobado'], ['enviado', 'Enviado']],
    rows: (db) => db.prepare(`SELECT u.email, u.name, a.kind, a.target, a.score, a.passed, a.submitted_at,
      CASE a.kind WHEN 'exam' THEN (SELECT title FROM modules WHERE exam_key = a.target)
        ELSE (SELECT title FROM lessons WHERE key = a.target) END AS title
      FROM attempts a JOIN users u ON u.id = a.user_id WHERE a.submitted_at IS NOT NULL ORDER BY u.email, a.submitted_at`).all()
      .map((r) => [r.email, r.name, KIND_LABELS[r.kind] ?? r.kind, r.target, r.title ?? '', r.score, r.passed ? 'sí' : 'no', iso(r.submitted_at)]),
  },
  certificates: {
    label: 'Certificados', file: 'certificados',
    columns: [['codigo', 'Código'], ['correo', 'Correo'], ['nombre', 'Nombre'], ['curso', 'Curso'], ['emitido', 'Emitido'], ['revocado', 'Revocado'], ['lecciones', 'Lecciones'], ['examenes', 'Exámenes']],
    rows: (db) => db.prepare(`SELECT c.code, u.email, c.name, c.course_title, c.issued_at, c.revoked_at, c.lesson_count, c.exam_count
      FROM certificates c JOIN users u ON u.id = c.user_id ORDER BY c.issued_at`).all()
      .map((r) => [r.code, r.email, r.name, r.course_title ?? '', iso(r.issued_at), iso(r.revoked_at), r.lesson_count, r.exam_count]),
  },
  statistics: {
    label: 'Estadísticas generales', file: 'estadisticas',
    columns: [['indicador', 'Indicador'], ['valor', 'Valor']],
    rows: (db) => [
      ['Usuarios', 'SELECT COUNT(*) FROM users'],
      ['Usuarios activos', "SELECT COUNT(*) FROM users WHERE status = 'active'"],
      ['Usuarios inactivos o suspendidos', "SELECT COUNT(*) FROM users WHERE status <> 'active'"],
      ['Cursos', 'SELECT COUNT(*) FROM courses'],
      ['Cursos publicados', "SELECT COUNT(*) FROM courses WHERE status = 'published'"],
      ['Lecciones', 'SELECT COUNT(*) FROM lessons'],
      ['Lecciones publicadas', "SELECT COUNT(*) FROM lessons WHERE status = 'published'"],
      ['Lecciones completadas', 'SELECT COUNT(*) FROM completions'],
      ['Evaluaciones enviadas', 'SELECT COUNT(*) FROM attempts WHERE submitted_at IS NOT NULL'],
      ['Evaluaciones aprobadas', 'SELECT COUNT(*) FROM attempts WHERE passed = 1'],
      ['Nota media', 'SELECT COALESCE(ROUND(AVG(best), 1), 0) FROM (SELECT MAX(score) AS best FROM attempts WHERE submitted_at IS NOT NULL GROUP BY user_id, kind, target)'],
      ['Certificados vigentes', 'SELECT COUNT(*) FROM certificates WHERE revoked_at IS NULL'],
      ['Certificados revocados', 'SELECT COUNT(*) FROM certificates WHERE revoked_at IS NOT NULL'],
    ].map(([label, sql]) => [label, Object.values(db.prepare(sql).get())[0]]),
  },
};

// ---------- CSV ----------

// Una celda que empieza así la interpretaría una hoja de cálculo como fórmula.
const FORMULA = /^[=+\-@\t\r]/;
const csvCell = (value) => {
  let text = String(value ?? '');
  if (typeof value === 'string' && FORMULA.test(text)) text = `'${text}`;
  return /[",;\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export const toCsv = (headers, rows) => `﻿${[headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;

/** Separador , o ; (el que use la primera línea). Comillas dobles al estilo RFC 4180. */
export function parseCsv(input) {
  const text = input.replace(/^﻿/, '');
  const first = text.split(/\r?\n/, 1)[0];
  const separator = first.split(';').length > first.split(',').length ? ';' : ',';
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (char === '"' && cell === '') quoted = true;
    else if (char === separator) { row.push(cell); cell = ''; } else if (char === '\n' || (char === '\r' && text[i + 1] === '\n')) {
      if (char === '\r') i++;
      rows.push([...row, cell]);
      row = [];
      cell = '';
    } else cell += char;
  }
  if (quoted) fail(400, 'El CSV tiene unas comillas sin cerrar.');
  if (cell !== '' || row.length) rows.push([...row, cell]);
  return rows;
}

// ---------- Excel (.xlsx): un zip de XML, sin dependencias ----------

// XML no admite casi ningún carácter de control.
const xml = (text) => String(text).replace(/[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/gu, '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const column = (index) => (index < 26 ? '' : column(Math.floor(index / 26) - 1)) + String.fromCharCode(65 + (index % 26));

function zip(files) {
  const parts = [];
  const directory = [];
  let offset = 0;
  for (const [name, text] of files) {
    const data = Buffer.from(text);
    const packed = deflateRawSync(data);
    const label = Buffer.from(name);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(8, 8);
    header.writeUInt32LE(0x00210000, 10); // 1980-01-01
    header.writeUInt32LE(crc32(data), 14);
    header.writeUInt32LE(packed.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(label.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    header.copy(entry, 6, 4, 30);
    entry.writeUInt32LE(offset, 42);
    directory.push(entry, label);
    parts.push(header, label, packed);
    offset += 30 + label.length + packed.length;
  }
  const size = directory.reduce((sum, part) => sum + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...directory, end]);
}

export function toXlsx(sheet, headers, rows) {
  const cell = (value, c, r) => {
    const ref = `${column(c)}${r + 1}`;
    // Los textos van como texto en línea: Excel nunca los evalúa como fórmula.
    return typeof value === 'number' ? `<c r="${ref}"><v>${value}</v></c>`
      : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(value ?? '')}</t></is></c>`;
  };
  const data = [headers, ...rows].map((row, r) => `<row r="${r + 1}">${row.map((v, c) => cell(v, c, r)).join('')}</row>`).join('');
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return zip([
    ['[Content_Types].xml', `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/></Types>`],
    ['_rels/.rels', `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${head}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="${xml(sheet.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`],
    ['xl/worksheets/sheet1.xml', `${head}<worksheet xmlns="${main}"><sheetData>${data}</sheetData></worksheet>`],
  ]);
}

/** Entradas de un zip, descomprimiendo solo lo que se pide y con tope (contra las bombas). */
function unzip(bytes, limit = 20_000_000) {
  const end = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) throw new Error('sin directorio');
  const entries = new Map();
  let at = bytes.readUInt32LE(end + 16);
  for (let i = bytes.readUInt16LE(end + 10); i > 0; i--) {
    const method = bytes.readUInt16LE(at + 10);
    const packed = bytes.readUInt32LE(at + 20);
    const nameLength = bytes.readUInt16LE(at + 28);
    const local = bytes.readUInt32LE(at + 42);
    const name = bytes.toString('utf8', at + 46, at + 46 + nameLength);
    entries.set(name, () => {
      const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
      const data = bytes.subarray(start, start + packed);
      return (method === 0 ? data : inflateRawSync(data, { maxOutputLength: limit })).toString('utf8');
    });
    at += 46 + nameLength + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32);
  }
  return entries;
}

const unxml = (text) => text.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[\da-f]+);/gi, (all, name) => {
  if (name[0] === '#') return String.fromCodePoint(name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1)));
  return { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[name.toLowerCase()];
});
const texts = (fragment) => [...fragment.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unxml(m[1])).join('');

/** La primera hoja como filas. Los números quedan como números. */
export function readXlsx(bytes) {
  try {
    const entries = unzip(bytes);
    const sheet = [...entries.keys()].filter((name) => /^xl\/worksheets\/[^/]+\.xml$/.test(name)).toSorted()[0];
    const shared = entries.has('xl/sharedStrings.xml')
      ? [...entries.get('xl/sharedStrings.xml')().matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1])) : [];
    const rows = [];
    for (const [, body] of entries.get(sheet)().matchAll(/<row(?:\s[^>]*)?(?<!\/)>([\s\S]*?)<\/row>/g)) {
      const row = [];
      for (const [, attributes, inner = ''] of body.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const letters = /r="([A-Z]{1,3})\d+"/.exec(attributes)?.[1];
        const index = letters ? [...letters].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : row.length;
        if (index >= 100) continue;
        const type = /\bt="(\w+)"/.exec(attributes)?.[1];
        const raw = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
        while (row.length < index) row.push('');
        row[index] = type === 'inlineStr' ? texts(inner)
          : raw === undefined ? ''
            : type === 's' ? shared[Number(raw)] ?? ''
              : type ? unxml(raw) : Number(raw);
      }
      rows.push(row);
      if (rows.length > MAX_ROWS + 1) break;
    }
    return rows;
  } catch {
    return fail(400, 'No se pudo leer el archivo: no es un libro de Excel (.xlsx) válido.');
  }
}

// ---------- Importar ----------

const plain = (value) => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase().replaceAll(' ', '_');
const invert = (labels) => Object.fromEntries(Object.entries(labels).flatMap(([key, label]) => [[plain(key), key], [plain(label), key]]));
const STATUS_VALUES = invert(STATUS_LABELS);
const ROLE_VALUES = invert(ROLE_LABELS);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Las mismas reglas que el registro (service.js): solo lo que el certificado puede dibujar.
const NAME = /^[\p{Script=Latin}\p{M} '’.\-]+$/u;

function when(value) {
  if (value === '' || value === undefined || value === null) return null;
  // Excel: días desde el 30/12/1899.
  const at = typeof value === 'number' ? Date.UTC(1899, 11, 30) + Math.round(value * 86_400_000)
    : /^\d{4}-\d{2}-\d{2}([T ][\d:.]+(Z|[+-]\d{2}:\d{2})?)?$/.test(String(value).trim()) ? Date.parse(String(value).trim()) : NaN;
  return Number.isFinite(at) && at > 0 && at < Date.now() + 86_400_000 ? at : NaN;
}

export const IMPORTS = {
  users: {
    label: 'Usuarios',
    required: ['nombre', 'correo'],
    optional: ['estado', 'rol'],
    prepare(db) {
      const existing = new Set(db.prepare('SELECT email FROM users').all().map((r) => r.email.toLowerCase()));
      const seen = new Set();
      return (row) => {
        const name = String(row.nombre ?? '').trim().replace(/\s+/g, ' ');
        const email = String(row.correo ?? '').trim().toLowerCase();
        const status = row.estado ? STATUS_VALUES[plain(row.estado)] : 'active';
        const errors = [];
        if (name.length < 3 || name.length > 60 || !NAME.test(name)) errors.push('nombre no válido (3 a 60 letras)');
        if (email.length > 120 || !EMAIL.test(email)) errors.push('correo no válido');
        if (!status) errors.push('estado desconocido (activa, inactiva o suspendida)');
        if (errors.length) return { errors };
        if (existing.has(email)) return { duplicate: `Ya existe una cuenta con ${email}.` };
        if (seen.has(email)) return { duplicate: `${email} está repetido en el archivo.` };
        seen.add(email);
        const warning = row.rol && ROLE_VALUES[plain(row.rol)] !== 'student'
          ? `El rol "${row.rol}" no se importa: ${email} se creará como estudiante.` : undefined;
        return { record: { name, email, status }, summary: `${name} · ${email} · ${STATUS_LABELS[status]}`, warning };
      };
    },
    insert(db, records, now) {
      const insert = db.prepare("INSERT INTO users (email, name, password, created_at, role, status) VALUES (?, ?, ?, ?, 'student', ?)");
      for (const { email, name, status } of records) {
        // Ninguna contraseña produce este valor: la cuenta necesita un enlace de restablecimiento.
        insert.run(email, name, `${randomBytes(16).toString('hex')}:sin-contrasena`, now, status);
      }
    },
  },
  progress: {
    label: 'Avance académico (lecciones completadas)',
    required: ['correo', 'leccion'],
    optional: ['completada'],
    prepare(db, now) {
      const users = new Map(db.prepare('SELECT id, email FROM users').all().map((r) => [r.email.toLowerCase(), r.id]));
      const lessons = new Set(db.prepare('SELECT key FROM lessons').all().map((r) => r.key));
      const done = new Set(db.prepare('SELECT user_id, lesson_id FROM completions').all().map((r) => `${r.user_id} ${r.lesson_id}`));
      const seen = new Set();
      return (row) => {
        const email = String(row.correo ?? '').trim().toLowerCase();
        const lesson = String(row.leccion ?? '').trim();
        const userId = users.get(email);
        const at = when(row.completada);
        const errors = [];
        if (!userId) errors.push(`no hay ninguna cuenta con el correo "${email}"`);
        if (!lessons.has(lesson)) errors.push(`la lección "${lesson}" no existe`);
        if (Number.isNaN(at)) errors.push('fecha no válida (usa AAAA-MM-DD, no futura)');
        if (errors.length) return { errors };
        const key = `${userId} ${lesson}`;
        if (done.has(key)) return { duplicate: `${email} ya tiene completada ${lesson}.` };
        if (seen.has(key)) return { duplicate: `${email} y ${lesson} se repiten en el archivo.` };
        seen.add(key);
        return { record: { userId, lesson, at: at ?? now }, summary: `${email} · ${lesson}` };
      };
    },
    insert(db, records) {
      const insert = db.prepare('INSERT INTO completions (user_id, lesson_id, completed_at) VALUES (?, ?, ?)');
      for (const { userId, lesson, at } of records) insert.run(userId, lesson, at);
    },
  },
};

/** Las filas del archivo como objetos { columna: valor }, con la fila del archivo en la que están. */
function read(format, bytes, { required, optional }) {
  let table;
  if (format === 'json') {
    let data;
    try {
      data = JSON.parse(bytes.toString('utf8').replace(/^﻿/, ''));
    } catch {
      fail(400, 'El archivo no es un JSON válido.');
    }
    const list = Array.isArray(data) ? data : data?.rows;
    if (!Array.isArray(list) || !list.every((item) => item && typeof item === 'object')) fail(400, 'El JSON debe ser una lista de filas.');
    const headers = [...new Set(list.slice(0, MAX_ROWS + 1).flatMap(Object.keys))];
    table = [headers, ...list.slice(0, MAX_ROWS + 1).map((item) => headers.map((h) => item[h]))];
  } else if (format === 'csv') {
    table = parseCsv(bytes.toString('utf8'));
  } else if (format === 'xlsx') {
    table = readXlsx(bytes);
  } else {
    fail(400, 'Ese formato no se puede importar.');
  }
  const headers = (table[0] ?? []).map(plain);
  const rows = table.slice(1)
    .map((cells, i) => ({ number: format === 'json' ? i + 1 : i + 2, cells }))
    .filter(({ cells }) => cells.some((cell) => String(cell ?? '').trim() !== ''));
  if (!rows.length) fail(400, 'El archivo no tiene filas de datos.');
  if (rows.length > MAX_ROWS) fail(400, `Se admiten como mucho ${MAX_ROWS} filas por importación.`);
  const missing = required.filter((name) => !headers.includes(name));
  if (missing.length) fail(400, `Faltan columnas en el archivo: ${missing.join(', ')}.`);
  return rows.map(({ number, cells }) => ({
    number,
    values: Object.fromEntries([...required, ...optional].map((name) => {
      const value = cells[headers.indexOf(name)];
      // Se quita el apóstrofo con el que la exportación neutraliza las fórmulas.
      return [name, typeof value === 'string' && value[0] === "'" && FORMULA.test(value.slice(1)) ? value.slice(1) : value];
    })),
  }));
}

export function createTransfer(db, { now = Date.now } = {}) {
  function analyse({ type, format, content }) {
    const spec = Object.hasOwn(IMPORTS, type) ? IMPORTS[type] : fail(400, 'Ese tipo de datos no se puede importar.');
    const rows = read(format, content, spec);
    const check = spec.prepare(db, now());
    const found = { records: [], sample: [], errors: [], duplicates: [], warnings: [] };
    for (const { number, values } of rows) {
      const { errors, duplicate, record, summary, warning } = check(values);
      if (errors) found.errors.push({ row: number, message: errors.join('; ') });
      else if (duplicate) found.duplicates.push({ row: number, message: duplicate });
      else {
        found.records.push(record);
        if (found.sample.length < 20) found.sample.push({ row: number, message: summary });
      }
      if (warning) found.warnings.push({ row: number, message: warning });
    }
    return { spec, total: rows.length, ...found };
  }

  return {
    export(name, format) {
      const dataset = Object.hasOwn(DATASETS, name) ? DATASETS[name] : fail(404, 'Ese conjunto de datos no existe.');
      if (!Object.hasOwn(FORMATS, format)) fail(400, 'Ese formato no existe.');
      const rows = dataset.rows(db);
      const keys = dataset.columns.map(([key]) => key);
      // En CSV y Excel van los títulos; en JSON, las claves. La importación reconoce ambos.
      const titles = dataset.columns.map(([, label]) => label);
      const bytes = format === 'xlsx' ? toXlsx(dataset.label, titles, rows)
        : format === 'csv' ? Buffer.from(toCsv(titles, rows))
          : Buffer.from(JSON.stringify({
            dataset: name, exportedAt: iso(now()),
            rows: rows.map((row) => Object.fromEntries(keys.map((key, i) => [key, row[i]]))),
          }, null, 2));
      return { bytes, type: FORMATS[format], rows: rows.length, filename: `${dataset.file}-${iso(now()).slice(0, 10)}.${format}` };
    },

    /** Revisa el archivo sin escribir nada. */
    preview(request) {
      const { total, records, sample, errors, duplicates, warnings } = analyse(request);
      return { total, create: records.length, sample, errors, duplicates, warnings };
    },

    /** Todo o nada: se vuelve a revisar dentro de la transacción; los duplicados se omiten. */
    commit(request) {
      return transaction(db, () => {
        const { spec, records, errors, duplicates } = analyse(request);
        if (errors.length) fail(400, `No se importó nada: el archivo tiene ${errors.length} filas con errores.`);
        spec.insert(db, records, now());
        return { created: records.length, skipped: duplicates.length };
      });
    },
  };
}
