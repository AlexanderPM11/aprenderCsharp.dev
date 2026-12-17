// Recuperación de contraseña por correo. La misma respuesta exista o no la cuenta: quien mira
// la respuesta no puede saber si un correo está registrado. El trabajo pesado (correo) no se espera.
export const FORGOT_MESSAGE = 'Si ese correo tiene una cuenta, te enviamos un enlace para elegir una contraseña nueva. Caduca en 1 hora.';

const siteOf = (origin) => (process.env.PUBLIC_URL ?? origin ?? '').replace(/\/+$/, '');

export function createRecovery({ users, mailer, audit, siteUrl = siteOf }) {
  return {
    /**
     * Crea el enlace (si la cuenta existe y está activa) y envía el correo.
     * Devuelve una promesa que nunca rechaza; quien llama no debe esperarla para responder.
     */
    request(email, origin, ip = '') {
      if (!mailer.enabled) {
        audit?.record({ action: 'auth.password.forgot', result: 'ok', ip, detail: { sent: false } });
        return Promise.resolve(false);
      }
      let created = null;
      try {
        created = users.createSelfReset(email);
      } catch {
        created = null;
      }
      if (!created) {
        audit?.record({ action: 'auth.password.forgot', result: 'ok', ip, detail: { sent: false } });
        return Promise.resolve(false);
      }
      audit?.record({
        actor: created.user, action: 'auth.password.forgot', target: `user:${created.user.id}`, result: 'ok', ip,
        detail: { sent: true },
      });
      const link = `${siteUrl(origin)}/restablecer#${created.token}`;
      const text = [
        'Hola:',
        '',
        'Alguien (o tú) pidió elegir una contraseña nueva en Aprende C#.',
        'Abre este enlace: vale una sola vez y caduca en 1 hora.',
        '',
        link,
        '',
        'Si no fuiste tú, ignora este correo: tu contraseña no cambia.',
        '',
      ].join('\n');
      return Promise.resolve()
        .then(() => mailer.sendTo({ to: created.user.email, subject: 'Elige una contraseña nueva · Aprende C#', text }))
        .then(() => true)
        .catch(() => false);
    },
  };
}
