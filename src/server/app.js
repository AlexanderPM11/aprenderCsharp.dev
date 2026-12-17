// Une el servicio con la base de datos real y protege las rutas de la API.
import { openDatabase } from './db.js';
import { createService, ServiceError } from './service.js';
import bank from './bank/index.js';

const cooldown = Number(process.env.QUIZ_COOLDOWN_SECONDS ?? 30);
export const service = createService(
  openDatabase(process.env.DATABASE_PATH ?? 'data/course.db'),
  bank,
  { cooldownMs: cooldown * 1000 },
);

const COOKIE = 'sesion';
// Dirección pública del sitio. Detrás de un proxy, la petición no dice cuál es.
export const publicUrl = (context) => (process.env.PUBLIC_URL ?? context.url.origin).replace(/\/+$/, '');

export const setSession = (context, token) => context.cookies.set(COOKIE, token, {
  path: '/', httpOnly: true, sameSite: 'lax', maxAge: 30 * 86_400,
  // Segura siempre, salvo que se declare que el sitio va por http (los navegadores la admiten en localhost).
  secure: !process.env.PUBLIC_URL?.startsWith('http://'),
});
export const clearSession = (context) => context.cookies.delete(COOKIE, { path: '/' });
export const sessionToken = (context) => context.cookies.get(COOKIE)?.value;

export const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});

// Freno simple contra quien prueba contraseñas: por dirección, en memoria.
const hits = new Map();
export function throttle(context, limit = 20, windowMs = 300_000) {
  const key = context.clientAddress;
  const recent = (hits.get(key) ?? []).filter((t) => t > Date.now() - windowMs);
  if (recent.length >= limit) throw new ServiceError(429, 'Demasiados intentos. Espera unos minutos.');
  if (hits.size > 10_000) hits.clear();
  hits.set(key, [...recent, Date.now()]);
}

async function readBody(request) {
  // Exigir JSON impide que un formulario de otra web actúe con tu sesión.
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    throw new ServiceError(415, 'Se esperaba JSON.');
  }
  if (Number(request.headers.get('content-length') ?? 0) > 20_000) throw new ServiceError(413, 'Petición demasiado grande.');
  const text = await request.text();
  if (text.length > 20_000) throw new ServiceError(413, 'Petición demasiado grande.');
  try {
    return JSON.parse(text || '{}') ?? {};
  } catch {
    throw new ServiceError(400, 'El JSON no es válido.');
  }
}

/** Envuelve una ruta: comprueba la sesión, lee el cuerpo y traduce los errores. */
export function route(action, { auth = true, body = true } = {}) {
  return async (context) => {
    try {
      const site = context.request.headers.get('sec-fetch-site');
      if (context.request.method !== 'GET' && site && !['same-origin', 'none'].includes(site)) {
        throw new ServiceError(403, 'Petición de otro origen.');
      }
      const user = service.userByToken(sessionToken(context));
      if (auth && !user) throw new ServiceError(401, 'Inicia sesión para continuar.');
      const data = body ? await readBody(context.request) : undefined;
      const result = await action({ context, user, data });
      return result instanceof Response ? result : json(result ?? {});
    } catch (error) {
      if (error instanceof ServiceError) return json({ error: error.message, ...error.data }, error.status);
      console.error(error);
      return json({ error: 'Algo falló en el servidor.' }, 500);
    }
  };
}
