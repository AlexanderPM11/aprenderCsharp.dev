// Cierra la sesión en todos los dispositivos, incluida la actual.
import { route, service, audit, clearSession } from '../../../server/app.js';

export const POST = route(({ context, user, ip }) => {
  service.endAllSessions(user.id);
  clearSession(context);
  audit.record({ actor: user, action: 'auth.logout.all', target: `user:${user.id}`, ip });
  return { message: 'Se cerraron todas tus sesiones.' };
});
