import { route, db } from '../../../../../../server/app.js';
import { createCertificates } from '../../../../../../server/certificates.js';

export const POST = route(({ context, audit }) => {
  const { code, user_id: userId } = createCertificates(db).restore(context.params.code);
  audit('certificate.restore', { target: `certificate:${code}`, detail: { userId } });
  return { message: 'Certificado restaurado: vuelve a verificarse.' };
}, { permission: 'certificates.manage', confirm: 'RESTAURAR' });
