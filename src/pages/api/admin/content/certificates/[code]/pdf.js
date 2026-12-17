import { route, db, service, settings, publicUrl } from '../../../../../../server/app.js';
import { createCertificates } from '../../../../../../server/certificates.js';
import { certificatePdf } from '../../../../../../server/certificate-pdf.js';
import { fail } from '../../../../../../server/errors.js';

import { brandOf } from '../../../../../../server/settings.js';
import { config } from '../../../../../../server/app.js';

export const GET = route(async ({ context }) => {
  const row = createCertificates(db).get(context.params.code) ?? fail(404, 'Ese certificado no existe.');
  const certificate = service.verify(row.code) ?? fail(409, 'Ese certificado está revocado.');
  const pdf = await certificatePdf(certificate, `${publicUrl(context)}/verificar/${certificate.code}`, brandOf(settings, config.filesDir));
  return new Response(pdf, {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `inline; filename="certificado-${certificate.code}.pdf"`,
      'cache-control': 'no-store',
    },
  });
}, { permission: 'certificates.manage', body: false });
