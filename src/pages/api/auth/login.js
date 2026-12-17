import { route, service, audit, db, settings, setSession, throttle } from '../../../server/app.js';
export const POST = route(({ context, data, ip }) => {
  throttle(context, settings.get('access.loginAttempts'));
  try {
    const { user, token } = service.login(data);
    setSession(context, token);
    if (user.role !== 'student') audit.record({ actor: user, action: 'auth.login', ip });
    return { user };
  } catch (error) {
    // Los intentos fallidos contra cuentas de administración quedan registrados.
    const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
    const account = db.prepare("SELECT id, email FROM users WHERE email = ? AND role <> 'student'").get(email);
    if (account) audit.record({ actor: account, action: 'auth.login', result: 'denied', ip });
    throw error;
  }
}, { auth: false });