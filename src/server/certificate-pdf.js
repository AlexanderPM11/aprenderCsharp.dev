// Certificado en PDF (A4 horizontal) con los colores del curso.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { COURSE_NAME, LESSONS, PHASES } from '../data/course.js';

const TEAL = rgb(0.06, 0.46, 0.43);
const INK = rgb(0.07, 0.07, 0.08);
const GREY = rgb(0.36, 0.36, 0.4);

export async function certificatePdf({ name, code, issuedAt }, verifyUrl) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Certificado ${code}`);
  const page = pdf.addPage([842, 595]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  // La fuente estándar no tiene todas las letras latinas: las que falten pierden el acento.
  const printable = (text) => [...text.normalize('NFC')].map((char) => {
    try { regular.encodeText(char); return char; } catch { return char.normalize('NFD').replace(/[^ -~]/g, '') || '?'; }
  }).join('');

  const center = (text, y, size, font = regular, color = INK) => {
    let fitted = size;
    while (font.widthOfTextAtSize(text, fitted) > 720 && fitted > 10) fitted -= 1;
    page.drawText(text, { x: (842 - font.widthOfTextAtSize(text, fitted)) / 2, y, size: fitted, font, color });
  };

  page.drawRectangle({ x: 24, y: 24, width: 794, height: 547, borderColor: TEAL, borderWidth: 3 });
  page.drawRectangle({ x: 34, y: 34, width: 774, height: 527, borderColor: TEAL, borderWidth: 0.75 });
  center('</>  APRENDE C#', 505, 18, bold, TEAL);
  center('Certificado de finalización', 440, 34, bold);
  center('Se reconoce que', 396, 14, regular, GREY);
  center(printable(name), 344, 34, bold, TEAL);
  page.drawLine({ start: { x: 221, y: 330 }, end: { x: 621, y: 330 }, thickness: 0.75, color: TEAL });
  center('completó satisfactoriamente el curso', 298, 14, regular, GREY);
  center(COURSE_NAME, 264, 20, bold);
  center(`${LESSONS.length} lecciones completadas y ${PHASES.length} exámenes aprobados`, 236, 13, regular, GREY);
  const date = new Intl.DateTimeFormat('es', { dateStyle: 'long', timeZone: 'UTC' }).format(issuedAt);
  center(`Finalizado el ${date} (UTC)`, 170, 13);
  center(`Identificador de validación: ${code}`, 130, 13, bold);
  center(`Verificar en ${verifyUrl}`, 108, 10, regular, GREY);
  center('Certificado de autoaprendizaje. No es una acreditación oficial.', 62, 9, regular, GREY);
  return pdf.save();
}
