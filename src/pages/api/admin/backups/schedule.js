import { route } from '../../../../server/app.js';
import { backups } from '../../../../server/plugins/backup.js';

// Programación, retención, avisos y carpeta. La carpeta solo la cambia quien tiene settings.security
// (lo comprueba saveSchedule, que es quien conoce el permiso de cada ajuste).
export const POST = route(({ data, user, ip }) => ({
  schedule: backups.saveSchedule(data, user, ip),
  message: 'Programación guardada.',
}), { permission: 'backups.schedule' });
