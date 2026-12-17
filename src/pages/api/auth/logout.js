import { route, service, sessionToken, clearSession } from '../../../server/app.js';
export const prerender = false;
export const POST = route(({ context }) => {
  service.logout(sessionToken(context));
  clearSession(context);
}, { auth: false });
