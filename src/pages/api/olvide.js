// "¿Olvidaste tu contraseña?": siempre la misma respuesta, exista o no la cuenta.
import { route, recovery } from '../../server/app.js';
import { throttle, limited, note } from '../../server/http.js';
import { sha256 } from '../../server/passwords.js';
import { FORGOT_MESSAGE } from '../../server/recovery.js';

export const POST = route(({ context, data, ip }) => {
  // Por IP sí se frena (429); por correo no se dice nada: se responde igual y no se hace más trabajo.
  throttle(context, 5, 3_600_000, `forgot-ip:${ip}`);
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  const key = `forgot-account:${sha256(email)}`;
  if (email && email.length <= 120 && !limited(key, 3, 3_600_000)) {
    note(key, 3_600_000);
    const origin = context.url.origin;
    // El correo y la creación del enlace van después de responder: el tiempo no delata la cuenta.
    setTimeout(() => { void recovery.request(email, origin, ip); }, 0);
  }
  return { message: FORGOT_MESSAGE };
}, { auth: false });
