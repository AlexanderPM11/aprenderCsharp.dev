import { route, service } from '../../../server/app.js';
export const POST = route(({ context, user, data }) => {
  const result = service.submit(user.id, context.params.id, data.answers);
  return { ...result, progress: service.progress(user.id) };
});
