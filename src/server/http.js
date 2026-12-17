// La envoltura de las rutas de la API: sesión, permiso, confirmación reforzada, cuerpo y errores.
import { ServiceError } from './errors.js';
import { can } from './permissions.js';

export const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});

/**
 * Dirección real de quien pide. Detrás de un proxy (Dokploy/Traefik) el socket es el proxy:
 * TRUST_PROXY dice cuántos proxies de confianza hay y se toma la IP que añadió el último de ellos
 * (contando desde la derecha), nunca la primera del encabezado, que cualquiera puede inventar.
 */
export function clientIp(context, env = process.env) {
  const socket = context.clientAddress ?? '';
  const hops = Number(env.TRUST_PROXY ?? 0);
  if (!Number.isInteger(hops) || hops <= 0) return socket;
  const forwarded = context.request?.headers?.get('x-forwarded-for') ?? '';
  const parts = forwarded.split(',').map((part) => part.trim()).filter(Boolean);
  const value = parts[parts.length - hops] ?? '';
  return /^[0-9a-fA-F:.]{2,45}$/.test(value) ? value : socket;
}

// Freno contra quien prueba contraseñas: intentos recientes por clave, en memoria.
const hits = new Map();
const announced = new Map();
const pruneMap = (map) => { if (map.size > 10_000) map.clear(); };
const recent = (key, windowMs) => {
  const list = (hits.get(key) ?? []).filter((t) => t > Date.now() - windowMs);
  if (list.length) hits.set(key, list); else hits.delete(key);
  return list;
};

export function throttle(context, limit = 20, windowMs = 300_000, key = clientIp(context)) {
  const list = recent(key, windowMs);
  if (list.length >= limit) throw new ServiceError(429, 'Demasiados intentos. Espera unos minutos.');
  pruneMap(hits);
  hits.set(key, [...list, Date.now()]);
}

/** Apunta un fallo en un límite sin lanzar (para cuentas: solo cuentan los intentos fallidos). */
export function note(key, windowMs = 900_000) {
  pruneMap(hits);
  hits.set(key, [...recent(key, windowMs), Date.now()]);
}

/** ¿Esa clave ya agotó su límite en la ventana? */
export const limited = (key, limit, windowMs) => recent(key, windowMs).length >= limit;

/** Olvida los fallos de una clave (por ejemplo, al acertar la contraseña). */
export function forget(key) {
  hits.delete(key);
  announced.delete(key);
}

/** Devuelve true una sola vez por ventana, cuando el bloqueo empieza: para registrar el aviso. */
export function announce(key, windowMs) {
  if ((announced.get(key) ?? 0) > Date.now()) return false;
  pruneMap(announced);
  announced.set(key, Date.now() + windowMs);
  return true;
}

/**
 * ¿La petición viene de este mismo sitio? Con Sec-Fetch-Site basta; si el navegador no lo manda,
 * se compara Origin (o Referer) con el host de la petición y con PUBLIC_URL. Sin ninguno de los
 * dos encabezados solo se acepta porque el cuerpo tiene que ser JSON (no lo puede enviar un formulario).
 */
function sameSite(request) {
  const site = request.headers.get('sec-fetch-site');
  if (site) return ['same-origin', 'none'].includes(site);
  const source = request.headers.get('origin') || request.headers.get('referer');
  if (!source) return true;
  try {
    const origin = new URL(source).origin;
    const allowed = new Set([new URL(request.url).origin]);
    if (process.env.PUBLIC_URL) {
      try { allowed.add(new URL(process.env.PUBLIC_URL).origin); } catch { /* PUBLIC_URL mal escrito: solo cuenta el host de la petición */ }
    }
    return allowed.has(origin);
  } catch {
    return false;
  }
}

function requireSize(length, maxBytes) {
  if (length > maxBytes) throw new ServiceError(413, 'Petición demasiado grande.');
}

async function readBody(request, kind, maxBytes) {
  // Exigir un tipo que un formulario no puede enviar impide que otra web actúe con tu sesión.
  const type = kind === true ? 'application/json' : 'application/octet-stream';
  if (!request.headers.get('content-type')?.startsWith(type)) {
    throw new ServiceError(415, kind === true ? 'Se esperaba JSON.' : 'Se esperaba un archivo.');
  }
  requireSize(Number(request.headers.get('content-length') ?? 0), maxBytes);
  if (kind === 'stream') return request.body;
  if (kind === 'raw') {
    const bytes = Buffer.from(await request.arrayBuffer());
    requireSize(bytes.length, maxBytes);
    return bytes;
  }
  const text = await request.text();
  requireSize(text.length, maxBytes);
  try {
    return JSON.parse(text || '{}') ?? {};
  } catch {
    throw new ServiceError(400, 'El JSON no es válido.');
  }
}

/**
 * route(action, opciones):
 *  auth        exige sesión (por defecto sí; con permission siempre).
 *  permission  nombre de permissions.js. Sin acceso al panel responde 404; sin ese permiso, 403.
 *  body        true (JSON) | false | 'raw' (Buffer) | 'stream' (sin leer). raw y stream: octet-stream.
 *  maxBytes    tamaño máximo del cuerpo (con 'stream' solo se mira content-length).
 *  confirm     frase (o función(contexto)): exige { confirm: frase, password: la propia }.
 */
export function createRoute({ currentUser, checkPassword, audit }) {
  return function route(action, { auth = true, body = true, permission, confirm, maxBytes = 20_000 } = {}) {
    return async (context) => {
      let user = null;
      const ip = clientIp(context);
      const record = (name, { target, detail, result } = {}) =>
        audit.record({ actor: user, action: name, target, detail, result, ip });
      const denied = () => record('access.denied', { target: context.url.pathname, result: 'denied' });
      try {
        if (context.request.method !== 'GET' && !sameSite(context.request)) {
          throw new ServiceError(403, 'Petición de otro origen.');
        }
        user = currentUser(context);
        if ((auth || permission || confirm) && !user) throw new ServiceError(401, 'Inicia sesión para continuar.');
        if (permission) {
          if (!can(user, 'admin.access')) throw new ServiceError(404, 'No encontrado.');
          if (!can(user, permission)) {
            denied();
            throw new ServiceError(403, 'No tienes permiso para hacer eso.');
          }
        }
        const data = body ? await readBody(context.request, body, maxBytes) : undefined;
        if (confirm) {
          throttle(context, 10, 300_000, `confirm:${user.id}`);
          const phrase = typeof confirm === 'function' ? confirm(context) : confirm;
          if (data?.confirm !== phrase) {
            denied();
            throw new ServiceError(400, `Para confirmar escribe exactamente: ${phrase}`);
          }
          if (!checkPassword(user.id, data.password)) {
            denied();
            throw new ServiceError(403, 'La contraseña no es correcta.');
          }
          delete data.password;
        }
        const result = await action({ context, user, data, ip, audit: record });
        return result instanceof Response ? result : json(result ?? {});
      } catch (error) {
        if (error instanceof ServiceError) return json({ error: error.message, ...error.data }, error.status);
        console.error(error);
        return json({ error: 'Algo falló en el servidor.' }, 500);
      }
    };
  };
}
