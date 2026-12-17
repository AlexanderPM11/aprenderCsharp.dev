import { route, service } from '../../../server/app.js';
export const prerender = false;
export const POST = route(({ user, data }) => service.startAttempt(user.id, data.kind, data.target));
