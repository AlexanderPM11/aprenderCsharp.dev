// Arranca el servidor compilado y lo despierta: así las tareas programadas empiezan
// aunque todavía no haya llegado ninguna visita.
import { openDatabase, transaction } from '../src/server/db.js';
import { config } from '../src/server/config.js';
import { hashPassword } from '../src/server/passwords.js';
import { createAudit } from '../src/server/audit.js';

// Primer arranque en un servidor nuevo: si se definen las dos variables, crea (o asciende) la
// cuenta administradora. Quítalas después de entrar y cambia la contraseña.
function bootstrapAdmin() {
  const email = (process.env.ADMIN_BOOTSTRAP_EMAIL ?? '').trim().toLowerCase();
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD ?? '';
  if (!email && !password) return;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 10 || password.length > 128) {
    throw new Error('ADMIN_BOOTSTRAP_EMAIL o ADMIN_BOOTSTRAP_PASSWORD no son válidos.');
  }
  const db = openDatabase(config.databasePath);
  try {
    const existing = db.prepare('SELECT id, role, status FROM users WHERE email = ?').get(email);
    if (existing) {
      if (existing.role === 'superadmin' && existing.status === 'active') return;
      transaction(db, () => {
        db.prepare("UPDATE users SET role = 'superadmin', status = 'active' WHERE id = ?").run(existing.id);
        createAudit(db).record({
          actor: { email: 'bootstrap' }, action: 'user.role', target: `user:${existing.id}`,
          detail: { from: existing.role, to: 'superadmin', bootstrap: true },
        });
      });
      return;
    }
    transaction(db, () => {
      const { lastInsertRowid } = db.prepare(
        "INSERT INTO users (email, name, password, role, status, created_at) VALUES (?, ?, ?, 'superadmin', 'active', ?)",
      ).run(email, 'Administrador', hashPassword(password), Date.now());
      createAudit(db).record({
        actor: { email: 'bootstrap' }, action: 'user.role', target: `user:${lastInsertRowid}`,
        detail: { from: '', to: 'superadmin', bootstrap: true },
      });
    });
  } finally {
    db.close();
  }
}

bootstrapAdmin();
await import('../dist/server/entry.mjs');

const host = !process.env.HOST || ['0.0.0.0', '::'].includes(process.env.HOST) ? 'localhost' : process.env.HOST;
const url = `http://${host}:${process.env.PORT ?? 4400}/api/me`;
for (let attempt = 0; attempt < 50; attempt++) {
  try {
    await fetch(url);
    break;
  } catch {
    await new Promise((ok) => setTimeout(ok, 200));
  }
}