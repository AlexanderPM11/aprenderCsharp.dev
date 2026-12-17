// Ficha de una cuenta: lo que necesita un diálogo con campos (el resto son data-action de admin.js).
import { api, dialog, toast, flash } from './admin.js';

const saved = (response) => { flash(response.message); location.reload(); };

const handlers = {
  async edit({ edit, name, email }) {
    const answer = await dialog({
      title: 'Editar datos', message: 'El nombre de los certificados ya emitidos no cambia.', confirmLabel: 'Guardar',
      fields: [
        { name: 'name', label: 'Nombre completo', value: name, required: true },
        { name: 'email', label: 'Correo', type: 'email', value: email, required: true },
      ],
      submit: (values) => api(edit, values),
    });
    if (answer) saved(answer.response);
  },

  async reset({ reset, email }) {
    const answer = await dialog({
      title: 'Restablecer contraseña',
      message: `Se creará un enlace de un solo uso, válido una hora, para ${email}. Los enlaces anteriores dejan de servir.`,
      confirmLabel: 'Crear enlace', submit: () => api(reset, {}),
    });
    if (!answer) return;
    const { link } = answer.response;
    const copy = await dialog({
      title: 'Enlace creado', message: 'Cópialo y entrégaselo a la persona. No se volverá a mostrar.',
      confirmLabel: 'Copiar enlace', fields: [{ name: 'link', label: 'Enlace', value: link }],
    });
    if (!copy) return;
    try {
      await navigator.clipboard.writeText(link);
      toast('Enlace copiado.');
    } catch {
      toast('No se pudo copiar. Crea otro enlace y cópialo a mano.', 'bad');
    }
  },

  async role({ role, current, options }) {
    const answer = await dialog({
      title: 'Cambiar rol', message: 'El rol decide qué puede hacer esta cuenta en el panel.', confirmLabel: 'Cambiar rol',
      fields: [{ name: 'role', label: 'Rol nuevo', options: JSON.parse(options), value: current }],
      phrase: 'CAMBIAR ROL', password: true, danger: true, submit: (values) => api(role, values),
    });
    if (answer) saved(answer.response);
  },

  async delete({ delete: url, email }) {
    const answer = await dialog({
      title: 'Eliminar cuenta',
      message: `Se borran para siempre la cuenta ${email}, su progreso, sus evaluaciones y sus certificados (dejarán de verificarse). No se puede deshacer.`,
      confirmLabel: 'Eliminar', phrase: `ELIMINAR ${email}`, password: true, danger: true,
      submit: (values) => api(url, values, 'DELETE'),
    });
    if (!answer) return;
    flash(answer.response.message);
    location.assign('/admin/usuarios');
  },
};

document.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-edit], button[data-reset], button[data-role], button[data-delete]');
  if (!button) return;
  const name = Object.keys(handlers).find((key) => key in button.dataset);
  handlers[name](button.dataset).catch((failure) => toast(failure.message, 'bad'));
});
