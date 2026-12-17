import { route, service } from '../../server/app.js';
export const prerender = false;
export const GET = route(({ user }) => ({ user, progress: user ? service.progress(user.id) : null }), { auth: false, body: false });
