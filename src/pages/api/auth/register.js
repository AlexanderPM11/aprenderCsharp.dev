import { route, service, setSession, throttle } from '../../../server/app.js';
export const prerender = false;
export const POST = route(({ context, data }) => {
  throttle(context);
  const { user, token } = service.register(data);
  setSession(context, token);
  return { user };
}, { auth: false });
