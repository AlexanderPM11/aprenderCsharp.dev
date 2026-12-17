import { route } from '../../../../server/app.js';
import { saveSettings } from '../../../../lib/save-settings.js';

// Cambiar la política de acceso es crítico: frase y contraseña propia.
export const POST = route((request) => saveSettings(request, true),
  { permission: 'settings.security', confirm: 'CAMBIAR SEGURIDAD' });
