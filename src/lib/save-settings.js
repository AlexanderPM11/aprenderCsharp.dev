// Guardado común de las dos rutas de ajustes (generales y de seguridad).
import { db, settings } from '../server/app.js';
import { notify } from '../server/settings.js';
import { fail } from '../server/errors.js';
import { can } from '../server/permissions.js';

export function saveSettings({ user, data, audit }, security) {
  const values = data?.values;
  if (!values || typeof values !== 'object') fail(400, 'No hay nada que guardar.');
  // Un ajuste puede exigir un permiso propio (también los que definan otros módulos).
  for (const key of Object.keys(values)) {
    const needed = settings.definition(key).permission;
    if (needed && !can(user, needed)) fail(403, 'No tienes permiso para cambiar ese ajuste.');
  }
  const changes = settings.update(values, { security });
  const changed = Object.keys(changes);
  if (!changed.length) return { message: 'No había cambios.' };
  audit('settings.update', { target: security ? 'settings:security' : 'settings', detail: { changes } });
  notify(db, settings, 'notifications.settingsChange', { title: 'Ajustes cambiados', body: `${user.email}: ${changed.join(', ')}` });
  return { message: 'Ajustes guardados.' };
}
