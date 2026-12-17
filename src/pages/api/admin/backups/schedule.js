import { route, service, settings, throttle } from '../../../../server/app.js';
import { backups } from '../../../../server/plugins/backup.js';
import { fail } from '../../../../server/errors.js';
import { can } from '../../../../server/permissions.js';

const PHRASE = 'CAMBIAR SEGURIDAD';

// Programación, retención, avisos y carpeta. La carpeta solo la cambia quien tiene settings.security
// (lo comprueba saveSchedule) y, como en Ajustes > Seguridad, con frase y contraseña propia.
export const POST = route(({ context, data, user, ip, audit }) => {
  const { confirm, password, ...values } = data ?? {};
  // El formulario reenvía la carpeta tal cual: solo hace falta confirmar si de verdad cambia.
  if (values.directory !== undefined && String(values.directory).trim() !== settings.get('backups.directory')) {
    if (!can(user, 'settings.security')) fail(403, 'No tienes permiso para cambiar eso.');
    throttle(context, 10, 300_000, `confirm:${user.id}`);
    if (confirm !== PHRASE) {
      audit('access.denied', { target: context.url.pathname, result: 'denied' });
      fail(400, `Para cambiar la carpeta de copias escribe exactamente: ${PHRASE}`);
    }
    if (!service.checkPassword(user.id, password)) {
      audit('access.denied', { target: context.url.pathname, result: 'denied' });
      fail(403, 'La contraseña no es correcta.');
    }
  }
  return { schedule: backups.saveSchedule(values, user, ip), message: 'Programación guardada.' };
}, { permission: 'backups.schedule' });
