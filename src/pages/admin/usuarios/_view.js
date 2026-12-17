// Textos y formatos comunes de las páginas de usuarios (el guion bajo evita que sea una ruta).
export const ROLE_NAMES = { student: 'Estudiante', admin: 'Administrador', superadmin: 'Superadministrador' };
export const STATUS_NAMES = { active: 'Activa', inactive: 'Inactiva', suspended: 'Suspendida' };
export const STATUS_TONES = { active: 'ok', inactive: 'off', suspended: 'bad' };
export const KIND_NAMES = { quiz: 'Cuestionario', exercise: 'Ejercicio', exam: 'Examen' };

export const options = (names) => Object.entries(names);

const format = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
export const when = (at) => (at ? format.format(at) : '—');
