import { createReadStream, statSync } from 'node:fs';
import { Readable } from 'node:stream';
import { route } from '../../../../../server/app.js';
import { backups } from '../../../../../server/plugins/backup.js';
import { fail } from '../../../../../server/errors.js';

// Solo superadministración. Se descarga cifrada: sin la clave del servidor no sirve para nada.
export const GET = route(({ context, user, ip, audit }) => {
  const item = backups.get(context.params.id) ?? fail(404, 'Esa copia no existe.');
  if (item.status !== 'ok') fail(409, 'Esa copia no está completa: no se puede descargar.');
  const path = backups.filePath(item.id);
  audit('backup.download', { target: `backup:${item.id}`, detail: { file: item.file } });
  return new Response(Readable.toWeb(createReadStream(path)), {
    headers: {
      'content-type': 'application/octet-stream',
      'content-length': String(statSync(path).size),
      'content-disposition': `attachment; filename="${item.file}"`,
      'cache-control': 'no-store',
    },
  });
}, { permission: 'backups.download', body: false });
