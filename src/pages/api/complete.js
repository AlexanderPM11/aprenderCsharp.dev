import { route, service } from '../../server/app.js';
export const prerender = false;
export const POST = route(({ user, data }) => {
  service.completeLesson(user.id, data.lesson);
  return { progress: service.progress(user.id) };
});
