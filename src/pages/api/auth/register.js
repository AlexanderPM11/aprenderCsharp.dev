import { route, service, settings, setSession, throttle } from '../../../server/app.js';
import { emailAllowed } from '../../../server/settings.js';
import { fail } from '../../../server/errors.js';
export const POST = route(({ context, data }) => {
  throttle(context, settings.get('access.loginAttempts'));
  if (!emailAllowed(settings, data.email)) fail(403, 'El registro solo admite correos de los dominios autorizados.');
  const { user, token } = service.register(data);
  setSession(context, token);
  return { user };
}, { auth: false });
