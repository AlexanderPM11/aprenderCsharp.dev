import { route, service, audit, sessionToken, clearSession } from '../../../server/app.js';
export const POST = route(({ context, user, ip }) => {
  service.logout(sessionToken(context));
  clearSession(context);
  if (user && user.role !== 'student') audit.record({ actor: user, action: 'auth.logout', ip });
}, { auth: false });
