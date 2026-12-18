import { route } from '../../../../server/app.js';
import { buildChallengeCode, getChallenge } from '../../../../server/challenges.js';
import { fail } from '../../../../server/errors.js';

export const POST = route(({ context, data }) => {
  const challenge = getChallenge(context.params.id) ?? fail(404, 'Ese reto no existe.');
  const code = buildChallengeCode(challenge, data.code);
  return { code, testCount: challenge.tests.length };
}, { maxBytes: 50_000 });
