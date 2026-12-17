import { route, content } from '../../../../../../server/app.js';

export const POST = route(({ context, data, audit }) => {
  const id = Number(context.params.id);
  content.move('lesson', id, data.direction);
  audit('content.lesson.move', { target: `lesson:${id}`, detail: { direction: data.direction } });
  return { message: 'Orden cambiado.' };
}, { permission: 'content.edit' });
