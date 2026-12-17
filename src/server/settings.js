// Ajustes de la plataforma: cada clave tiene tipo, límites y valor por defecto.
// Los secretos NO van aquí: solo en variables de entorno.
import { fail } from './errors.js';

const CORE = {
  'site.name': { type: 'string', default: 'Aprende C#', min: 1, max: 40 },
  'access.registrationOpen': { type: 'boolean', default: true, permission: 'settings.security' },
  'access.sessionDays': { type: 'integer', default: 30, min: 1, max: 365, permission: 'settings.security' },
};

export function createSettings(db) {
  const definitions = new Map(Object.entries(CORE));
  const definitionOf = (key) => definitions.get(key) ?? fail(400, `El ajuste "${key}" no existe.`);

  function check(key, value) {
    const { type, min = 0, max = Number.MAX_SAFE_INTEGER, values } = definitionOf(key);
    const clean = type === 'string' && typeof value === 'string' ? value.trim() : value;
    const ok = type === 'boolean' ? typeof clean === 'boolean'
      : type === 'integer' ? Number.isInteger(clean) && clean >= min && clean <= max
      : typeof clean === 'string' && clean.length >= min && clean.length <= max && (!values || values.includes(clean));
    if (!ok) fail(400, `Valor no válido para "${key}".`);
    return clean;
  }

  function get(key) {
    const definition = definitionOf(key);
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    return row ? JSON.parse(row.value) : definition.default;
  }

  return {
    get,
    /** Un paquete puede añadir sus claves: { type, default, min, max, values, permission }. */
    define(key, definition) { definitions.set(key, definition); },
    definition: definitionOf,
    set(key, value) {
      const clean = check(key, value);
      db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value')
        .run(key, JSON.stringify(clean));
      return clean;
    },
    all: () => Object.fromEntries([...definitions.keys()].map((key) => [key, get(key)])),
  };
}
