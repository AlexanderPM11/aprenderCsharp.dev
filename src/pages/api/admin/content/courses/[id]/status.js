import { route, content } from '../../../../../../server/app.js';

const DONE = { published: 'Curso publicado.', draft: 'Curso retirado del sitio: vuelve a borrador.', archived: 'Curso archivado.' };

export const POST = route(({ context, data, audit }) => {
  const id = Number(context.params.id);
  content.setCourseStatus(id, data.status);
  audit('content.course.status', { target: `course:${id}`, detail: { status: data.status } });
  const hidden = data.status === 'published' && !content.publishedTree().some((course) => course.id === id);
  return { message: hidden ? 'Publicado, pero aún no se ve: publica al menos una lección.' : DONE[data.status] };
}, { permission: 'content.publish' });
