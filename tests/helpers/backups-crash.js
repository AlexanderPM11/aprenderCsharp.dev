// Restaura y mata el proceso a mitad del intercambio (lo usa backups-service.test.js).
import { assemble } from './backups.js';

const [folder, id] = process.argv.slice(2);
const w = assemble(folder, { hooks: { step: (name) => { if (name === 'files-moved') process.exit(7); } } });
const boss = w.db.prepare("SELECT id, email, role FROM users WHERE role = 'superadmin'").get();
w.backups.restore(Number(id), { ...boss }, '::1');
await w.jobs.idle();
