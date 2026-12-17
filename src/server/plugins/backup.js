// Arranque de las copias de seguridad: tareas, ajustes y planificador. Lo carga app.js.
import { createBackups } from '../backup.js';

/** El servicio de copias, para las páginas y la API (existe cuando app.js ya cargó). */
export let backups;

export default function ({ db, config, settings, audit, jobs, maintenance }) {
  backups = createBackups({ db, config, settings, audit, jobs, maintenance });
  backups.recover();
  // Cada minuto; no hace nada durante el mantenimiento de una restauración.
  jobs.schedule('backups', (now) => backups.tick(now));
}
