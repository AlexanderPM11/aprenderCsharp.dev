import { route, throttle } from '../../server/app.js';
import { mailer } from '../../server/mailer.js';
import { fail } from '../../server/errors.js';

const text = (value, min, max, message) => {
  if (typeof value !== 'string' || value.trim().length < min || value.length > max) fail(400, message);
  return value.trim();
};

export const POST = route(async ({ context, data }) => {
  // Campo trampa: las personas no lo ven, los bots sí lo rellenan.
  if (data.website) return { sent: true };
  throttle(context, 3, 600_000, `report:${context.clientAddress}`);
  throttle(context, 40, 3_600_000, 'report:all');
  const page = text(data.page, 2, 300, 'Indica la página donde viste el error.');
  const detail = text(data.detail, 10, 4000, 'Cuéntanos qué pasó con al menos 10 caracteres (máximo 4000).');
  const email = typeof data.email === 'string' ? data.email.trim().slice(0, 200) : '';
  if (!mailer.enabled) fail(503, 'El envío de correo no está disponible ahora.');
  try {
    await mailer.sendReport({ page, detail, email });
  } catch {
    fail(502, 'No se pudo enviar el reporte. Inténtalo más tarde.');
  }
  return { sent: true };
}, { auth: false });
