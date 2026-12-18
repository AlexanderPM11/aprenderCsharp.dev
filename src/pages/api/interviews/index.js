import { route, interviews } from '../../../server/app.js';
import { fail } from '../../../server/errors.js';

export const GET = route(({ user, context }) => {
  const slug = context.url.searchParams.get('phase') ?? '';
  const phase = interviews.phase(slug);
  if (!phase) fail(404, 'Esa entrevista no existe.');
  return { phase, stats: interviews.stats(user.id, slug), history: interviews.history(user.id, slug) };
}, { body: false });
