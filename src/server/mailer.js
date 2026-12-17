// Envío de correo por SMTP. Las credenciales salen solo de variables de entorno
// (o del archivo .env, que git ignora) y nunca se devuelven por ninguna ruta.
import { existsSync } from 'node:fs';
import nodemailer from 'nodemailer';

// Carga .env sin pisar variables ya definidas (así las pruebas pueden desactivar el envío).
if (existsSync('.env')) {
  try { process.loadEnvFile('.env'); } catch { /* un .env ilegible no debe tumbar el servidor */ }
}

const clean = (value, max) => String(value ?? '').replace(/[\r\n\u0000]+/g, ' ').trim().slice(0, max);

export function createMailer(env = process.env, createTransport = nodemailer.createTransport) {
  const host = env.SMTP_HOST;
  const to = env.CONTACT_RECIPIENT_EMAIL;
  const enabled = Boolean(host && env.SMTP_USERNAME && env.SMTP_PASSWORD && env.SMTP_FROM_ADDRESS && to);
  let transport = null;
  const open = () => transport ??= createTransport({
    host,
    port: Number(env.SMTP_PORT ?? 587),
    // 465 usa TLS desde el inicio; 587 negocia STARTTLS y se exige.
    secure: String(env.SMTP_USE_SSL).toLowerCase() === 'true',
    requireTLS: String(env.SMTP_USE_SSL).toLowerCase() !== 'true',
    auth: { user: env.SMTP_USERNAME, pass: env.SMTP_PASSWORD },
    connectionTimeout: 10_000,
    socketTimeout: 15_000,
  });
  const from = () => ({ name: clean(env.SMTP_FROM_NAME, 60) || 'Aprende C#', address: env.SMTP_FROM_ADDRESS });

  return {
    enabled,
    /** Correo genérico del sitio (por ejemplo, el enlace para elegir contraseña nueva). */
    async sendTo({ to, subject, text }) {
      if (!enabled) throw Object.assign(new Error('El envío de correo no está configurado.'), { disabled: true });
      await open().sendMail({ from: from(), to, subject: clean(subject, 160), text: String(text ?? '') });
    },
    // Reporte de error de una persona: llega al correo de contacto, con su correo en Reply-To si lo dio.
    async sendReport({ page, detail, email }) {
      if (!enabled) throw Object.assign(new Error('El envío de correo no está configurado.'), { disabled: true });
      const reply = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(email ?? '') ? email : undefined;
      await open().sendMail({
        from: from(),
        to,
        replyTo: reply,
        subject: `Reporte de error: ${clean(page, 80)}`,
        text: `Página: ${clean(page, 300)}\nCorreo de la persona: ${reply ?? '(no lo indicó)'}\n\n${String(detail).slice(0, 4000)}\n`,
      });
    },
  };
}

export const mailer = createMailer();
