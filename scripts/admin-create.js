// Convierte una cuenta existente en superadministradora: npm run admin:create -- correo@ejemplo.com
import { config } from '../src/server/config.js';
import { openDatabase, transaction } from '../src/server/db.js';
import { createAudit } from '../src/server/audit.js';

const email = (process.argv[2] ?? '').trim().toLowerCase();
if (!email) {
  console.error('Uso: npm run admin:create -- correo@ejemplo.com');
  process.exit(1);
}

const db = openDatabase(config.databasePath);
const user = db.prepare('SELECT id, role FROM users WHERE email = ?').get(email);
if (!user) {
  console.error('No hay ninguna cuenta con ese correo. Créala primero en /cuenta.');
  db.close();
  process.exit(1);
}
transaction(db, () => {
  db.prepare("UPDATE users SET role = 'superadmin', status = 'active' WHERE id = ?").run(user.id);
  createAudit(db).record({ actor: { email: 'cli' }, action: 'user.role', target: `user:${user.id}`, detail: { from: user.role, to: 'superadmin' } });
});
db.close();
console.log('Listo: esa cuenta es superadministradora. El panel está en /admin.');
