// Certificado en PDF (A4 horizontal) con los colores, textos y logo de los ajustes.
import { PDFDocument, StandardFonts, rgb, PDFString } from 'pdf-lib';
import { checkPng } from './image-guard.js';

const INK = rgb(0.07, 0.07, 0.08);
const GREY = rgb(0.36, 0.36, 0.4);
const hex = (value) => rgb(...[1, 3, 5].map((at) => parseInt(value.slice(at, at + 2), 16) / 255));

/** brand: lo que devuelve brandOf() (server/settings.js). */
export async function certificatePdf({ name, code, issuedAt, course, lessons, exams }, verifyUrl, brand) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Certificado ${code}`);
  const page = pdf.addPage([842, 595]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const accent = hex(brand.accent);

  // La fuente estándar no tiene todas las letras latinas: las que falten pierden el acento.
  const printable = (text) => [...text.normalize('NFC')].map((char) => {
    try { regular.encodeText(char); return char; } catch { return char.normalize('NFD').replace(/[^ -~]/g, '') || '?'; }
  }).join('');

  const center = (text, y, size, font = regular, color = INK) => {
    let fitted = size;
    while (font.widthOfTextAtSize(text, fitted) > 720 && fitted > 8) fitted -= 1;
    const width = font.widthOfTextAtSize(text, fitted);
    const x = (842 - width) / 2;
    page.drawText(text, { x, y, size: fitted, font, color });
    return { x, y, width, size: fitted };
  };

  page.drawRectangle({ x: 24, y: 24, width: 794, height: 547, borderColor: accent, borderWidth: 3 });
  page.drawRectangle({ x: 34, y: 34, width: 774, height: 527, borderColor: accent, borderWidth: 0.75 });

  let logo = brand.showLogo && brand.logo;
  // Quien llame puede traer bytes no comprobados: un PNG que se inflaría sin límite no se incrusta.
  if (logo?.type === 'png') {
    try { checkPng(logo.bytes); } catch { logo = null; }
  }
  if (logo) {
    const image = await (logo.type === 'png' ? pdf.embedPng(logo.bytes) : pdf.embedJpg(logo.bytes));
    const scale = Math.min(200 / image.width, 56 / image.height);
    page.drawImage(image, { x: (842 - image.width * scale) / 2, y: 496, width: image.width * scale, height: image.height * scale });
  }
  center(printable(`${logo ? '' : '</>  '}${brand.site.toLocaleUpperCase('es')}`), logo ? 478 : 505, logo ? 14 : 18, bold, accent);
  center(printable(brand.title), 436, 34, bold);
  center(printable(brand.intro), 396, 14, regular, GREY);
  center(printable(name), 344, 34, bold, accent);
  page.drawLine({ start: { x: 221, y: 330 }, end: { x: 621, y: 330 }, thickness: 0.75, color: accent });
  center(printable(brand.completion ?? 'completó satisfactoriamente el curso'), 298, 14, regular, GREY);
  center(printable(course), 264, 20, bold);
  center(`${lessons} lecciones completadas y ${exams} exámenes aprobados`, 236, 13, regular, GREY);
  const date = new Intl.DateTimeFormat('es', { dateStyle: 'long', timeZone: 'UTC' }).format(issuedAt);
  center(`Finalizado el ${date} (UTC)`, brand.signerName ? 206 : 170, 13);
  if (brand.signerName) {
    page.drawLine({ start: { x: 321, y: 174 }, end: { x: 521, y: 174 }, thickness: 0.5, color: GREY });
    center(printable(brand.signerName), 159, 12, bold);
    if (brand.signerRole) center(printable(brand.signerRole), 145, 10, regular, GREY);
  }
  center(`Identificador de validación: ${code}`, 122, 13, bold);
  center(`Verificar en ${verifyUrl}`, 103, 10, regular, GREY);
  if (brand.organization) center(printable(`Emitido por ${brand.organization}`), 80, 11, regular, GREY);
  if (brand.note) center(printable(brand.note), 60, 9, regular, GREY);
  const developerName = brand.developerName === undefined ? 'Alexander Polanco' : brand.developerName;
  const developerUrl = brand.developerUrl === undefined ? 'https://github.com/AlexanderPM11' : brand.developerUrl;
  if (developerName) {
    const urlLabel = developerUrl ? ` · ${developerUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')}` : '';
    const credit = center(printable(`Desarrollado por ${developerName}${urlLabel}`), 40, 9, regular, GREY);
    if (/^https:\/\/[^\s]+$/.test(developerUrl)) {
      const annotation = pdf.context.obj({
        Type: 'Annot', Subtype: 'Link',
        Rect: [credit.x - 2, credit.y - 3, credit.x + credit.width + 2, credit.y + credit.size + 2],
        Border: [0, 0, 0],
        A: { Type: 'Action', S: 'URI', URI: PDFString.of(developerUrl) },
      });
      page.node.addAnnot(pdf.context.register(annotation));
    }
  }
  return pdf.save();
}
