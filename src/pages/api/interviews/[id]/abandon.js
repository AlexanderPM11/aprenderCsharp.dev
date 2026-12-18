import { route, interviews } from '../../../../server/app.js';

export const POST = route(({ user, context }) => interviews.abandon(user.id, context.params.id));
