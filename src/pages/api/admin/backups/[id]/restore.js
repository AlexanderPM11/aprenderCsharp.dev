import { route } from '../../../../../server/app.js';
import { backups } from '../../../../../server/plugins/backup.js';

// Sustituye TODO por el contenido de la copia. Confirmación reforzada: frase + contraseña propia.
export const POST = route(({ context, user, ip }) => ({ jobId: backups.restore(context.params.id, user, ip) }),
  { permission: 'backups.restore', confirm: 'RESTAURAR' });
