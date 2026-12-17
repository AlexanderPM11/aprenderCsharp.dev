import { route } from '../../../../server/app.js';
import { backups } from '../../../../server/plugins/backup.js';

export const POST = route(() => {
  backups.markRead();
  return { message: 'Avisos marcados como leídos.' };
}, { permission: 'backups.view' });
