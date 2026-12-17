import { route, content } from '../../../../../server/app.js';

export const POST = route(({ data, audit }) => {
  const id = content.createCourse(data);
  audit('content.course.create', { target: `course:${id}`, detail: { slug: data.slug } });
  return { id, message: 'Curso creado como borrador.' };
}, { permission: 'content.edit' });
