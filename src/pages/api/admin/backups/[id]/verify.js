import { route } from '../../../../../server/app.js';
import { backups } from '../../../../../server/plugins/backup.js';

// Descifra la copia y comprueba huellas, integridad de la base y compatibilidad (en segundo plano).
export const POST = route(({ context, user, ip }) => ({ jobId: backups.verify(context.params.id, user, ip) }),
  { permission: 'backups.import' });
