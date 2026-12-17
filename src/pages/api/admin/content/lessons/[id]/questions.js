import { route, content } from '../../../../../../server/app.js';
import { fail } from '../../../../../../server/errors.js';

export const PUT = route(({ context, data, audit }) => {
  const id = Number(context.params.id);
  // El examen es de un módulo: tiene su propia ruta.
  if (data.scope !== 'quiz' && data.scope !== 'exercise') fail(400, 'Ese tipo de evaluación no existe.');
  content.setQuestions(data.scope, id, data.items);
  audit('content.questions.update', { target: `lesson:${id}`, detail: { scope: data.scope, count: data.items.length } });
  return { message: data.scope === 'quiz' ? 'Evaluación guardada.' : 'Ejercicio guardado.' };
}, { permission: 'content.edit', maxBytes: 1_000_000 });
