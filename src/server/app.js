// Une el servicio con la base de datos real y protege las rutas de la API.
import { config } from './config.js';
import { openReloadable } from './db.js';
import { createService } from './service.js';
import { createContent, seedContent } from './content.js';
import { createInterviews } from './interviews.js';
import { createSettings } from './settings.js';
import { createAudit } from './audit.js';
import { createUsers } from './users.js';
import { createJobs } from './jobs.js';
import { createRoute } from './http.js';
import { can } from './permissions.js';
import { createRecovery } from './recovery.js';
import { mailer } from './mailer.js';

export { json, throttle } from './http.js';

export { config };
export const db = openReloadable(config.databasePath);
// Mientras active sea true, el sitio responde 503 (lo usa la restauración).
export const maintenance = { active: false };
seedContent(db);
export const content = createContent(db);
export const interviews = createInterviews(db, { content });
export const settings = createSettings(db);
export const audit = createAudit(db);
export const users = createUsers(db);
export const jobs = createJobs(db);
export const recovery = createRecovery({ users, mailer, audit });

const cooldown = Number(process.env.QUIZ_COOLDOWN_SECONDS ?? 30);
export const service = createService(db, { cooldownMs: cooldown * 1000, content, settings });

// Punto de extensión: cada archivo de plugins/ registra sus tareas, ajustes y horarios.
for (const plugin of Object.values(import.meta.glob('./plugins/*.js', { eager: true }))) {
  plugin.default({ db, config, content, settings, audit, users, jobs, service, maintenance });
}
jobs.recover();
jobs.start();

const COOKIE = 'sesion';
// Dirección pública del sitio. Detrás de un proxy, la petición no dice cuál es.
export const publicUrl = (context) => (process.env.PUBLIC_URL ?? context.url.origin).replace(/\/+$/, '');

export const setSession = (context, token) => context.cookies.set(COOKIE, token, {
  path: '/', httpOnly: true, sameSite: 'lax', maxAge: settings.get('access.sessionDays') * 86_400,
  // Segura siempre, salvo que se declare que el sitio va por http (los navegadores la admiten en localhost).
  secure: !process.env.PUBLIC_URL?.startsWith('http://'),
});
export const clearSession = (context) => context.cookies.delete(COOKIE, { path: '/' });
export const sessionToken = (context) => context.cookies.get(COOKIE)?.value;
export const currentUser = (context) => service.userByToken(sessionToken(context));

export const route = createRoute({ currentUser, audit, checkPassword: service.checkPassword });

/**
 * Guarda de las páginas del panel. Uso, arriba de cada página:
 *   const user = adminPage(Astro, 'audit.view'); if (user instanceof Response) return user;
 */
export function adminPage(context, permission = 'admin.access') {
  const user = currentUser(context);
  if (!user) return context.redirect(`/cuenta?volver=${encodeURIComponent(context.url.pathname)}`);
  if (!can(user, permission)) return new Response(null, { status: 404 });
  return user;
}
