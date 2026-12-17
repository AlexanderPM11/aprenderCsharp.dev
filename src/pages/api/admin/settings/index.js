import { route } from '../../../../server/app.js';
import { saveSettings } from '../../../../lib/save-settings.js';

export const POST = route((request) => saveSettings(request, false), { permission: 'settings.edit' });
