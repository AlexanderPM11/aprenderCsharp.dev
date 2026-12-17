import { route, settings, config } from '../../../../server/app.js';
import { saveLogo, removeLogo } from '../../../../server/settings.js';

export const POST = route(async ({ data, audit }) => {
  const name = await saveLogo(config.filesDir, settings, data);
  audit('settings.logo', { target: 'settings', detail: { file: name, bytes: data.length } });
  return { message: 'Logo guardado.' };
}, { permission: 'settings.edit', body: 'raw', maxBytes: 2048 * 1024 });

export const DELETE = route(({ audit }) => {
  removeLogo(config.filesDir, settings);
  audit('settings.logo', { target: 'settings', detail: { file: null } });
  return { message: 'Logo quitado.' };
}, { permission: 'settings.edit', body: false });
