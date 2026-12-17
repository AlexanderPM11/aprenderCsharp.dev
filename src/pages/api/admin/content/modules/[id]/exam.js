import { route, content } from '../../../../../../server/app.js';

export const PUT = route(({ context, data, audit }) => {
  const id = Number(context.params.id);
  content.setQuestions('exam', id, data.items);
  audit('content.questions.update', { target: `module:${id}`, detail: { scope: 'exam', count: data.items.length } });
  return { message: 'Examen guardado.' };
}, { permission: 'content.edit', maxBytes: 1_000_000 });
