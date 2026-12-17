// Segunda barrera para /admin y /api/admin: aunque una página o ruta nueva olvide su guarda,
// quien no administra no entra. El permiso concreto lo comprueba cada una (adminPage o route).
import { defineMiddleware } from 'astro:middleware';
import { adminPage, currentUser, json, maintenance } from './server/app.js';
import { can } from './server/permissions.js';

export const onRequest = defineMiddleware((context, next) => {
  if (maintenance.active) {
    return new Response('El sitio está en mantenimiento. Vuelve en unos minutos.', {
      status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'retry-after': '30' },
    });
  }
  const path = context.url.pathname.toLowerCase();
  if (path === '/admin' || path.startsWith('/admin/')) {
    const user = adminPage(context);
    if (user instanceof Response) return user;
  } else if (path === '/api/admin' || path.startsWith('/api/admin/')) {
    const user = currentUser(context);
    if (!user) return json({ error: 'Inicia sesión para continuar.' }, 401);
    if (!can(user, 'admin.access')) return json({ error: 'No encontrado.' }, 404);
  }
  return next();
});
