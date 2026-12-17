import { route, users } from '../../../../../server/app.js';
import { auditRefusal } from '../../../../../server/users.js';

export const POST = route(({ context, user, data, audit }) => {
  const { id } = context.params;
  const before = users.get(id);
  const after = auditRefusal(audit, 'user.edit', id, () => users.update(user, id, data));
  audit('user.edit', {
    target: `user:${after.id}`,
    detail: { before: { name: before.name, email: before.email }, after: { name: after.name, email: after.email } },
  });
  return { message: 'Datos guardados.' };
}, { permission: 'users.edit' });

export const DELETE = route(({ context, user, audit }) => {
  const { id } = context.params;
  const gone = auditRefusal(audit, 'user.delete', id, () => users.remove(user, id));
  audit('user.delete', { target: `user:${gone.id}`, detail: { email: gone.email, role: gone.role } });
  return { message: `Se borró la cuenta ${gone.email}.` };
}, { permission: 'users.delete', confirm: (context) => `ELIMINAR ${users.get(context.params.id)?.email ?? ''}` });
