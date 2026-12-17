import { route, service } from '../../server/app.js';
export const prerender = false;
export const DELETE = route(({ user }) => {
  service.reset(user.id);
  return { progress: service.progress(user.id) };
});
