import { route, content } from '../../../../../../server/app.js';

export const POST = route(({ context, data, audit }) => {
  const id = Number(context.params.id);
  content.updateCourse(id, data);
  audit('content.course.update', { target: `course:${id}`, detail: { fields: Object.keys(data) } });
  return { message: 'Curso guardado.' };
}, { permission: 'content.edit' });
