import { route, content } from '../../../../../../server/app.js';

const DONE = { published: 'Lección publicada.', draft: 'Lección retirada del sitio: vuelve a borrador.', archived: 'Lección archivada.' };

export const POST = route(({ context, data, audit }) => {
  const id = Number(context.params.id);
  content.setLessonStatus(id, data.status);
  audit('content.lesson.status', { target: `lesson:${id}`, detail: { status: data.status } });
  const empty = data.status === 'published' && !content.getLesson(id).explanation.trim();
  return { message: empty ? 'Publicada sin explicación: en el sitio se verá como "en preparación".' : DONE[data.status] };
}, { permission: 'content.publish' });
