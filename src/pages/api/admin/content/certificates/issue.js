import { route, service } from '../../../../../server/app.js';
import { fail } from '../../../../../server/errors.js';

export const POST = route(({ data, audit }) => {
  const userId = Number(data.userId);
  const courseId = Number(data.courseId);
  if (!service.issueCertificate(userId, courseId)) fail(409, 'No se emitió: ya lo tiene o le falta algo por completar.');
  audit('certificate.issue', { target: `user:${userId}`, detail: { courseId } });
  return { message: 'Certificado emitido.' };
}, { permission: 'certificates.manage' });
