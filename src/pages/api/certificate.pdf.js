import { route, service, json, publicUrl, settings, config } from '../../server/app.js';
import { certificatePdf } from '../../server/certificate-pdf.js';
import { brandOf } from '../../server/settings.js';
export const GET = route(async ({ context, user }) => {
  const progress = service.progress(user.id);
  const course = context.url.searchParams.get('curso');
  const certificate = course === null ? progress.certificate
    : Object.hasOwn(progress.certificates, course) ? progress.certificates[course] : null;
  if (!certificate) return json({ error: 'Aún no has completado todo el curso.' }, 403);
  const pdf = await certificatePdf(certificate, `${publicUrl(context)}/verificar/${certificate.code}`, brandOf(settings, config.filesDir));
  const disposition = context.url.searchParams.has('descargar') ? 'attachment' : 'inline';
  return new Response(pdf, {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `${disposition}; filename="certificado-${certificate.code}.pdf"`,
      'cache-control': 'no-store',
    },
  });
}, { body: false });