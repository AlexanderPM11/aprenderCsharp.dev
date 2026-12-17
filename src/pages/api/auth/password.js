// Cambio de contraseña de la propia cuenta con sesión iniciada. Cierra las demás sesiones.
import { route, service, audit, throttle, sessionToken } from '../../../server/app.js';

export const POST = route(({ context, user, data, ip }) => {
  throttle(context, 10, 300_000, `password:${user.id}`);
  service.changePassword(user.id, data.current, data.next);
  service.revokeOtherSessions(user.id, sessionToken(context));
  audit.record({ actor: user, action: 'auth.password.change', target: `user:${user.id}`, ip });
  return { message: 'Contraseña cambiada. Se cerraron tus sesiones en otros dispositivos.' };
});
