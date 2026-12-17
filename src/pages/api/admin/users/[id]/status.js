import { route, users } from '../../../../../server/app.js';
import { auditRefusal } from '../../../../../server/users.js';

export const POST = route(({ context, user, data, audit }) => {
  const { id } = context.params;
  const from = users.get(id)?.status;
  const after = auditRefusal(audit, 'user.status', id, () => users.setStatus(user, id, data.status));
  audit('user.status', { target: `user:${after.id}`, detail: { from, to: after.status } });
  return { message: 'Estado actualizado.' };
}, { permission: 'users.status' });
