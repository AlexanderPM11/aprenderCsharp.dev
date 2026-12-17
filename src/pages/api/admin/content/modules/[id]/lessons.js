import { route, content } from '../../../../../../server/app.js';

export const POST = route(({ context, data, audit }) => {
  const id = content.createLesson(Number(context.params.id), data);
  audit('content.lesson.create', { target: `lesson:${id}`, detail: { slug: data.slug } });
  return { id, message: 'Lección creada como borrador.' };
}, { permission: 'content.edit', maxBytes: 1_000_000 });
