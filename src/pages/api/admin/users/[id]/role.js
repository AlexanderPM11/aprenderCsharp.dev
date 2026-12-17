import { route, users } from '../../../../../server/app.js';
import { auditRefusal } from '../../../../../server/users.js';

export const POST = route(({ context, user, data, audit }) => {
  const { id } = context.params;
  const from = users.get(id)?.role;
  const after = auditRefusal(audit, 'user.role', id, () => users.setRole(user, id, data.role));
  audit('user.role', { target: `user:${after.id}`, detail: { from, to: after.role } });
  return { message: 'Rol actualizado.' };
}, { permission: 'users.roles', confirm: 'CAMBIAR ROL' });
