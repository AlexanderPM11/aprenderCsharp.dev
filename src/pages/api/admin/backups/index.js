import { route } from '../../../../server/app.js';
import { backups } from '../../../../server/plugins/backup.js';

// Historial para quien lo consulta por la API (la página lo pinta en el servidor).
export const GET = route(() => ({ backups: backups.list(), restores: backups.restores() }),
  { permission: 'backups.view', body: false });

// Copia completa manual: se hace en segundo plano; la respuesta trae la tarea para seguir su avance.
export const POST = route(({ user, ip }) => {
  const { id, jobId } = backups.create({ actor: user, ip });
  return { id, jobId };
}, { permission: 'backups.create' });
