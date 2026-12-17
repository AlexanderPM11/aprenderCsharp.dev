import { route, content } from '../../../../../../server/app.js';

const options = { permission: 'content.edit' };

export const POST = route(({ context, data, audit }) => {
  const id = Number(context.params.id);
  content.updateModule(id, data);
  audit('content.module.update', { target: `module:${id}`, detail: { fields: Object.keys(data) } });
  return { message: 'Módulo guardado.' };
}, options);

export const DELETE = route(({ context, audit }) => {
  const { id, slug } = content.getModule(context.params.id);
  content.deleteModule(id);
  audit('content.module.delete', { target: `module:${id}`, detail: { slug } });
  return { message: 'Módulo borrado.' };
}, { ...options, confirm: 'ELIMINAR' });
