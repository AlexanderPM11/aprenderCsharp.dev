import { route, users, publicUrl } from '../../../../../server/app.js';
import { auditRefusal } from '../../../../../server/users.js';

export const POST = route(({ context, user, audit }) => {
  const { id } = context.params;
  const { token, expiresAt, user: target } = auditRefusal(audit, 'user.reset.create', id, () => users.createReset(user, id));
  audit('user.reset.create', { target: `user:${target.id}` });
  // La ficha va tras "#": el navegador no la envía al servidor ni queda en sus registros.
  return { link: `${publicUrl(context)}/restablecer#${token}`, expiresAt };
}, { permission: 'users.reset' });
