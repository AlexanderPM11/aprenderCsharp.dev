// Sin sesión: la ficha del enlace es la credencial.
import { route, users, audit, throttle, clearSession } from '../../server/app.js';

export const POST = route(({ context, data, ip }) => {
  throttle(context, 20, 300_000, `reset:${ip}`);
  try {
    const user = users.useReset(data.token, data.password);
    audit.record({ actor: user, action: 'auth.password.reset', target: `user:${user.id}`, ip });
    clearSession(context);
    return { message: 'Contraseña cambiada. Ya puedes entrar con ella.' };
  } catch (error) {
    if (error.status === 400) audit.record({ action: 'auth.password.reset', result: 'denied', ip, detail: { reason: error.message } });
    throw error;
  }
}, { auth: false });
