import { route, content } from '../../../../../../server/app.js';

export const POST = route(({ context, data, audit }) => {
  const id = content.createModule(Number(context.params.id), data);
  audit('content.module.create', { target: `module:${id}`, detail: { slug: data.slug } });
  return { id, message: 'Módulo creado.' };
}, { permission: 'content.edit' });
