import { route, content } from '../../../../../../server/app.js';

export const POST = route(({ context, data, audit }) => {
  const id = Number(context.params.id);
  content.updateLesson(id, data);
  audit('content.lesson.update', { target: `lesson:${id}`, detail: { fields: Object.keys(data) } });
  return { message: 'Lección guardada.' };
}, { permission: 'content.edit', maxBytes: 1_000_000 });

export const DELETE = route(({ context, audit }) => {
  const { id, key } = content.getLesson(context.params.id);
  content.deleteLesson(id);
  audit('content.lesson.delete', { target: `lesson:${id}`, detail: { key } });
  return { message: 'Lección borrada.' };
}, { permission: 'content.edit', confirm: 'ELIMINAR' });
