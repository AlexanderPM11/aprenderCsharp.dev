// Ajustes de la plataforma: cada clave tiene tipo, límites y valor por defecto.
// Los secretos NO van aquí: solo en variables de entorno.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { transaction } from './db.js';
import { fail } from './errors.js';
import { checkPng } from './image-guard.js';

const SECURITY = 'settings.security';
const EMAIL = /^([^\s@]+@[^\s@]+\.[^\s@]+)?$/;
const DOMAINS = /^([a-z0-9-]+(\.[a-z0-9-]+)+(, [a-z0-9-]+(\.[a-z0-9-]+)+)*)?$/;

/** Contraste WCAG entre dos colores #rrggbb. */
function contrast(a, b) {
  const luminance = (hex) => [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const [low, high] = [luminance(a), luminance(b)].toSorted((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}
// El acento se usa en texto sobre el fondo: tiene que leerse (4,5 a 1).
const color = (value, background) => ({
  type: 'string', default: value, max: 7, normalize: (v) => v.toLowerCase(),
  pattern: /^#[0-9a-f]{6}$/, check: (v) => contrast(v, background) >= 4.5,
});
const line = (max, value = '', min = 0) => ({ type: 'string', default: value, min, max });

const CORE = {
  'site.name': line(40, 'Aprende C#', 1),
  'site.description': line(200),
  'site.organization': line(80),
  'site.contactEmail': { ...line(120), pattern: EMAIL },
  'site.announcement': line(300),
  'identity.accentLight': color('#0f766e', '#ffffff'),
  'identity.accentDark': color('#5eead4', '#000000'),
  // Nombre del archivo del logo dentro de la carpeta files. Solo lo cambian saveLogo y removeLogo.
  'identity.logo': { ...line(80), internal: true },
  'access.registrationOpen': { type: 'boolean', default: true, permission: SECURITY },
  'access.sessionDays': { type: 'integer', default: 30, min: 1, max: 365, permission: SECURITY },
  'access.allowedEmailDomains': {
    ...line(500), permission: SECURITY, pattern: DOMAINS,
    normalize: (v) => v.toLowerCase().split(/[\s,;]+/).filter(Boolean).join(', '),
  },
  'access.loginAttempts': { type: 'integer', default: 20, min: 5, max: 100, permission: SECURITY },
  'certificate.title': line(60, 'Certificado de finalización', 3),
  'certificate.intro': line(80, 'Se reconoce que', 3),
  'certificate.completion': line(80, 'completó satisfactoriamente el curso', 3),
  'certificate.developerName': line(80, 'Alexander Polanco'),
  'certificate.developerUrl': { type: 'string', default: 'https://github.com/AlexanderPM11', min: 0, max: 200, pattern: /^(https:\/\/[^\s]+)?$/ },
  'certificate.note': line(160, 'Certificado de autoaprendizaje. No es una acreditación oficial.'),
  'certificate.signerName': line(60),
  'certificate.signerRole': line(60),
  'certificate.showLogo': { type: 'boolean', default: true },
  // Preparado para una etapa futura: hoy la entrevista es complementaria y no bloquea nada.
  'interviews.required': { type: 'boolean', default: false },
  'notifications.dataImport': { type: 'boolean', default: true },
  'notifications.settingsChange': { type: 'boolean', default: true },
  'storage.maxLogoKB': { type: 'integer', default: 512, min: 16, max: 2048 },
  'storage.maxImportKB': { type: 'integer', default: 2048, min: 64, max: 4096 },
};

export function createSettings(db) {
  const definitions = new Map(Object.entries(CORE));
  const definitionOf = (key) => definitions.get(key) ?? fail(400, `El ajuste "${key}" no existe.`);

  function check(key, value) {
    const { type, min = 0, max = Number.MAX_SAFE_INTEGER, values, pattern, check: valid, normalize } = definitionOf(key);
    let clean = type === 'string' && typeof value === 'string' ? value.trim() : value;
    if (normalize && typeof clean === 'string') clean = normalize(clean);
    const ok = type === 'boolean' ? typeof clean === 'boolean'
      : type === 'integer' ? Number.isInteger(clean) && clean >= min && clean <= max
      : typeof clean === 'string' && clean.length >= min && clean.length <= max && (!values || values.includes(clean))
        && (!pattern || pattern.test(clean)) && (!valid || valid(clean));
    if (!ok) fail(400, `Valor no válido para "${key}".`);
    return clean;
  }

  function get(key) {
    const definition = definitionOf(key);
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    return row ? JSON.parse(row.value) : definition.default;
  }

  function set(key, value) {
    const clean = check(key, value);
    db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value')
      .run(key, JSON.stringify(clean));
    return clean;
  }

  return {
    get,
    set,
    /** Un paquete puede añadir sus claves: { type, default, min, max, values, permission }. */
    define(key, definition) { definitions.set(key, definition); },
    definition: definitionOf,
    all: () => Object.fromEntries([...definitions.keys()].map((key) => [key, get(key)])),

    /**
     * Cambia varios ajustes de una vez: o todos son válidos o no se guarda ninguno.
     * Los de seguridad solo entran con { security: true } (van por su propia ruta).
     * Devuelve { clave: [antes, ahora] } de lo que cambió.
     */
    update(values, { security = false } = {}) {
      const entries = Object.entries(values ?? {});
      if (!entries.length) fail(400, 'No hay nada que guardar.');
      const clean = entries.map(([key, value]) => {
        const definition = definitionOf(key);
        if (definition.internal) fail(400, `El ajuste "${key}" no se puede cambiar así.`);
        if ((definition.permission === SECURITY) !== security) {
          fail(400, security ? `"${key}" no es un ajuste de seguridad.` : `"${key}" es un ajuste de seguridad: se cambia en su propio apartado.`);
        }
        return [key, check(key, value)];
      });
      return transaction(db, () => Object.fromEntries(clean.flatMap(([key, value]) => {
        const before = get(key);
        if (before === value) return [];
        set(key, value);
        return [[key, [before, value]]];
      })));
    },
  };
}

/** ¿Puede registrarse este correo? Sin dominios configurados, cualquiera. */
export function emailAllowed(settings, email) {
  const domains = settings.get('access.allowedEmailDomains');
  if (!domains) return true;
  const domain = String(email ?? '').trim().toLowerCase().split('@').pop();
  return domains.split(', ').includes(domain);
}

/** CSS que aplica los colores propios; vacío si son los de siempre. */
export function themeCss(settings) {
  const keys = ['identity.accentLight', 'identity.accentDark'];
  const [light, dark] = keys.map((key) => settings.get(key));
  if (keys.every((key) => settings.get(key) === CORE[key].default)) return '';
  // :root:root gana a global.css sin depender del orden de las hojas.
  return `:root:root { --accent: light-dark(${light}, ${dark}); --on-accent: light-dark(#ffffff, #000000); --soft: color-mix(in srgb, var(--accent) 14%, var(--bg)); }`;
}

/** Aviso en la tabla notifications, si la preferencia lo permite. */
export function notify(db, settings, preference, { level = 'info', title, body = '' }) {
  if (!settings.get(preference)) return;
  db.prepare('INSERT INTO notifications (at, level, title, body) VALUES (?, ?, ?, ?)').run(Date.now(), level, title, body);
}

// ---------- Logo ----------

const LOGO = /^logo-[0-9a-f]{12}\.(png|jpg)$/;
const MAX_PIXELS = 2000;

/** Tipo y tamaño leídos de los propios bytes: la extensión y lo que diga el navegador no cuentan. */
function inspect(bytes) {
  if (bytes.length > 24 && bytes.subarray(0, 8).equals(Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'))) {
    return { type: 'png', width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    for (let at = 2; at + 9 < bytes.length;) {
      const marker = bytes[at + 1];
      if (bytes[at] !== 0xff) break;
      // SOF0..SOF15, salvo las tablas C4, C8 y CC.
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { type: 'jpg', width: bytes.readUInt16BE(at + 7), height: bytes.readUInt16BE(at + 5) };
      }
      at += 2 + bytes.readUInt16BE(at + 2);
    }
  }
  return fail(400, 'El logo debe ser una imagen PNG o JPEG.');
}

function removeOld(filesDir, keep) {
  if (!existsSync(filesDir)) return;
  for (const name of readdirSync(filesDir)) {
    if (LOGO.test(name) && name !== keep) rmSync(join(filesDir, name), { force: true });
  }
}

/** Valida y guarda el logo en la carpeta files (entra en los respaldos). Devuelve su nombre. */
export async function saveLogo(filesDir, settings, bytes) {
  const limit = settings.get('storage.maxLogoKB');
  if (bytes.length > limit * 1024) fail(413, `El logo admite como mucho ${limit} KB.`);
  const { type, width, height } = inspect(bytes);
  if (!width || !height || width > MAX_PIXELS || height > MAX_PIXELS) fail(400, `El logo debe medir como mucho ${MAX_PIXELS} píxeles por lado.`);
  // Antes de que pdf-lib descomprima nada: una "bomba" PNG se rechaza sin inflarla.
  if (type === 'png') checkPng(bytes);
  try {
    // La prueba definitiva: que el certificado en PDF pueda incrustarlo.
    const probe = await PDFDocument.create();
    await (type === 'png' ? probe.embedPng(bytes) : probe.embedJpg(bytes));
    probe.addPage();
    await probe.save();
  } catch {
    fail(400, 'La imagen está dañada o usa un formato que no se admite.');
  }
  const name = `logo-${createHash('sha256').update(bytes).digest('hex').slice(0, 12)}.${type}`;
  mkdirSync(filesDir, { recursive: true });
  writeFileSync(join(filesDir, `${name}.tmp`), bytes);
  renameSync(join(filesDir, `${name}.tmp`), join(filesDir, name));
  settings.set('identity.logo', name);
  removeOld(filesDir, name);
  return name;
}

export function removeLogo(filesDir, settings) {
  settings.set('identity.logo', '');
  removeOld(filesDir);
}

/** El logo actual, o null si no hay (o su archivo ya no está). */
export function logoOf(settings, filesDir) {
  const name = settings.get('identity.logo');
  const path = join(filesDir, name);
  return LOGO.test(name) && existsSync(path) ? { url: `/files/${name}`, type: name.slice(-3), path } : null;
}

/** El logo, o null si ya no pasa la guarda (por ejemplo, un archivo puesto a mano): el PDF sale sin él. */
function safeLogo(logo) {
  try {
    if (logo.type === 'png') checkPng(logo.bytes);
    return logo;
  } catch {
    return null;
  }
}

/** Todo lo que el certificado toma de los ajustes. */
export function brandOf(settings, filesDir) {
  const logo = logoOf(settings, filesDir);
  return {
    site: settings.get('site.name'),
    organization: settings.get('site.organization'),
    accent: settings.get('identity.accentLight'),
    title: settings.get('certificate.title'),
    intro: settings.get('certificate.intro'),
    completion: settings.get('certificate.completion'),
    developerName: settings.get('certificate.developerName'),
    developerUrl: settings.get('certificate.developerUrl'),
    note: settings.get('certificate.note'),
    signerName: settings.get('certificate.signerName'),
    signerRole: settings.get('certificate.signerRole'),
    showLogo: settings.get('certificate.showLogo'),
    logo: logo && safeLogo({ ...logo, bytes: readFileSync(logo.path) }),
  };
}
