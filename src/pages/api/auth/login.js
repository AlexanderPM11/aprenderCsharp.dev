import { route, service, audit, db, settings, setSession, throttle } from '../../../server/app.js';
import { sha256 } from '../../../server/passwords.js';
import { limited, note, forget, announce } from '../../../server/http.js';
import { ServiceError } from '../../../server/errors.js';

const ACCOUNT_LIMIT = 10;
const ACCOUNT_WINDOW = 900_000;
const TOO_MANY = 'Demasiados intentos. Espera unos minutos.';

export const POST = route(({ context, data, ip }) => {
  // Dos frenos: por IP (access.loginAttempts) y por cuenta (10 fallos en 15 minutos).
  // El de la cuenta solo cuenta fallos y su respuesta es la misma exista o no el correo.
  const ipKey = `login-ip:${ip}`;
  const ipLimit = settings.get('access.loginAttempts');
  if (limited(ipKey, ipLimit, 300_000)) {
    if (announce(`lock:${ipKey}`, 300_000)) audit.record({ action: 'auth.lockout', result: 'denied', ip, detail: { scope: 'ip' } });
    throw new ServiceError(429, TOO_MANY);
  }
  throttle(context, ipLimit, 300_000, ipKey);

  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  const accountKey = `login-account:${sha256(email)}`;
  if (email && limited(accountKey, ACCOUNT_LIMIT, ACCOUNT_WINDOW)) {
    if (announce(`lock:${accountKey}`, ACCOUNT_WINDOW)) {
      audit.record({ action: 'auth.lockout', result: 'denied', ip, detail: { scope: 'account' } });
    }
    throw new ServiceError(429, TOO_MANY);
  }
  try {
    const { user, token } = service.login(data);
    forget(accountKey);
    forget(`lock:${accountKey}`);
    setSession(context, token);
    if (user.role !== 'student') audit.record({ actor: user, action: 'auth.login', ip });
    return { user };
  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      if (email) {
        note(accountKey, ACCOUNT_WINDOW);
        if (limited(accountKey, ACCOUNT_LIMIT, ACCOUNT_WINDOW) && announce(`lock:${accountKey}`, ACCOUNT_WINDOW)) {
          audit.record({ action: 'auth.lockout', result: 'denied', ip, detail: { scope: 'account' } });
        }
      }
    }
    // Los intentos fallidos contra cuentas de administración quedan registrados.
    const account = db.prepare("SELECT id, email FROM users WHERE email = ? AND role <> 'student'").get(email);
    if (account) audit.record({ actor: account, action: 'auth.login', result: 'denied', ip });
    throw error;
  }
}, { auth: false });
