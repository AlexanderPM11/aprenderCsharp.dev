import { route } from '../../../../server/app.js';
import { backups } from '../../../../server/plugins/backup.js';

// El archivo llega como octet-stream (un formulario de otra web no puede enviarlo). Se guarda con
// un nombre propio, nunca el que traiga; luego una tarea lo descifra y valida.
export const POST = route(async ({ context, user, ip }) => {
  const { id, jobId } = await backups.importStream(context.request.body, user, { ip });
  return { id, jobId };
}, { permission: 'backups.import', body: 'stream', maxBytes: 1024 ** 3 });
