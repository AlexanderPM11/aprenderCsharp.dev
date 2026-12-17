// La envoltura de las rutas de la API: sesión, permiso, confirmación reforzada, cuerpo y errores.
import { ServiceError } from './errors.js';
import { can } from './permissions.js';

export const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});

// Freno simple contra quien prueba contraseñas: por dirección (u otra clave), en memoria.
const hits = new Map();
export function throttle(context, limit = 20, windowMs = 300_000, key = context.clientAddress) {
  const recent = (hits.get(key) ?? []).filter((t) => t > Date.now() - windowMs);
  if (recent.length >= limit) throw new ServiceError(429, 'Demasiados intentos. Espera unos minutos.');
  if (hits.size > 10_000) hits.clear();
  hits.set(key, [...recent, Date.now()]);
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
      const record = (name, { target, detail, result } = {}) =>
        audit.record({ actor: user, action: name, target, detail, result, ip: context.clientAddress });
      const denied = () => record('access.denied', { target: context.url.pathname, result: 'denied' });
      try {
        const site = context.request.headers.get('sec-fetch-site');
        if (context.request.method !== 'GET' && site && !['same-origin', 'none'].includes(site)) {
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
        const result = await action({ context, user, data, ip: context.clientAddress, audit: record });
        return result instanceof Response ? result : json(result ?? {});
      } catch (error) {
        if (error instanceof ServiceError) return json({ error: error.message, ...error.data }, error.status);
        console.error(error);
        return json({ error: 'Algo falló en el servidor.' }, 500);
      }
    };
  };
}
