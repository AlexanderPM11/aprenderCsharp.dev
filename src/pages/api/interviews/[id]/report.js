import { route, interviews } from '../../../../server/app.js';

export const POST = route(({ user, context, data }) => interviews.submitReport(user.id, context.params.id, data.report), { maxBytes: 250_000 });
