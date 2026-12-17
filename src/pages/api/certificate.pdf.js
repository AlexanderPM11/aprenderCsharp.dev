import { route, service, json } from '../../server/app.js';
import { certificatePdf } from '../../server/certificate-pdf.js';
export const prerender = false;
export const GET = route(async ({ context, user }) => {
  const { certificate } = service.progress(user.id);
  if (!certificate) return json({ error: 'Aún no has completado todo el curso.' }, 403);
  const pdf = await certificatePdf(certificate, `${context.url.origin}/verificar/${certificate.code}`);
  const disposition = context.url.searchParams.has('descargar') ? 'attachment' : 'inline';
  return new Response(pdf, {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `${disposition}; filename="certificado-${certificate.code}.pdf"`,
      'cache-control': 'no-store',
    },
  });
}, { body: false });
