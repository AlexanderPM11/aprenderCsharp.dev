import { route, settings, config, content, publicUrl } from '../../../../server/app.js';
import { certificatePdf } from '../../../../server/certificate-pdf.js';
import { brandOf } from '../../../../server/settings.js';

// PDF de ejemplo con los ajustes guardados y datos ficticios, para previsualizar el certificado.
export const GET = route(async ({ context }) => {
  const course = content.publishedTree()[0];
  const sample = {
    name: 'Ana Pérez',
    code: 'CS-0000-0000-0000',
    issuedAt: Date.now(),
    course: course?.title ?? 'Curso de ejemplo',
    lessons: course?.modules.flatMap((m) => m.lessons).length ?? 0,
    exams: course?.modules.filter((m) => m.hasExam).length ?? 0,
  };
  const pdf = await certificatePdf(sample, `${publicUrl(context)}/verificar/${sample.code}`, brandOf(settings, config.filesDir));
  return new Response(pdf, {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': 'inline; filename="certificado-ejemplo.pdf"',
      'cache-control': 'no-store',
    },
  });
}, { permission: 'settings.view', body: false });
