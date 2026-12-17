import { route, service, audit, settings, setSession, throttle } from '../../../server/app.js';
import { emailAllowed } from '../../../server/settings.js';
import { fail } from '../../../server/errors.js';
export const POST = route(({ context, data, ip }) => {
  // Pocos registros por IP y hora: frena la creación masiva de cuentas. (El límite es configurable.)
  const limit = Math.max(1, Number(process.env.REGISTER_LIMIT_PER_HOUR ?? 5) || 5);
  throttle(context, limit, 3_600_000, `register:${ip}`);
  // Campo trampa: las personas no lo ven, los bots sí lo rellenan. Se responde como si nada.
  if (typeof data.website === 'string' && data.website.trim()) return { user: null };
  if (!emailAllowed(settings, data.email)) fail(403, 'El registro solo admite correos de los dominios autorizados.');
  const { user, token } = service.register(data);
  setSession(context, token);
  audit.record({ actor: user, action: 'auth.register', target: `user:${user.id}`, ip });
  return { user };
}, { auth: false });
