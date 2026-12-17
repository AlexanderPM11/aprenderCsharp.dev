import { route } from '../../../../server/app.js';
import { backups } from '../../../../server/plugins/backup.js';

// Borrar una copia: irreversible, pide la frase y la contraseña de quien lo hace.
export const DELETE = route(({ context, user, ip }) => {
  backups.remove(context.params.id, user, ip);
  return { message: 'Copia eliminada.' };
}, { permission: 'backups.delete', confirm: 'ELIMINAR' });
