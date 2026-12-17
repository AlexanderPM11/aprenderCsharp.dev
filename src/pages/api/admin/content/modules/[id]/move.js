import { route, content } from '../../../../../../server/app.js';

export const POST = route(({ context, data, audit }) => {
  const id = Number(context.params.id);
  content.move('module', id, data.direction);
  audit('content.module.move', { target: `module:${id}`, detail: { direction: data.direction } });
  return { message: 'Orden cambiado.' };
}, { permission: 'content.edit' });
