import { route, jobs } from '../../../../server/app.js';
import { fail } from '../../../../server/errors.js';
export const GET = route(({ context }) => ({ job: jobs.get(context.params.id) ?? fail(404, 'Esa tarea no existe.') }),
  { permission: 'admin.access', body: false });