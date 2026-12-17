import { route, db } from '../../../../../../server/app.js';
import { createCertificates } from '../../../../../../server/certificates.js';

export const POST = route(({ context, audit }) => {
  const { code, user_id: userId } = createCertificates(db).revoke(context.params.code);
  audit('certificate.revoke', { target: `certificate:${code}`, detail: { userId } });
  return { message: 'Certificado revocado: ya no se verifica.' };
}, { permission: 'certificates.manage', confirm: 'REVOCAR' });
