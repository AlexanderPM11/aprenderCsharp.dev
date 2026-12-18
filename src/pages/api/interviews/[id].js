import { route, interviews } from '../../../server/app.js';
import { fail } from '../../../server/errors.js';

export const GET = route(({ user, context }) => interviews.get(user.id, context.params.id) ?? fail(404, 'Esa entrevista no existe.'), { body: false });
