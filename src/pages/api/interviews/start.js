import { route, interviews } from '../../../server/app.js';

export const POST = route(({ user, data }) => interviews.start(user.id, data.phase));
