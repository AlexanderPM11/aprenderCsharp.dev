// Qué puede hacer cada rol. Es un mapa fijo: no se edita desde el panel.
export const ROLES = ['student', 'admin', 'superadmin'];
export const STATUSES = ['active', 'inactive', 'suspended'];

const ADMIN = [
  'admin.access', 'dashboard.view',
  'users.view', 'users.edit', 'users.status', 'users.reset',
  'content.view', 'content.edit', 'content.publish', 'certificates.manage',
  'backups.view', 'backups.create', 'backups.delete', 'backups.schedule',
  'data.export', 'audit.view', 'settings.view', 'settings.edit',
];
const SUPERADMIN_ONLY = [
  'users.roles', 'users.delete', 'users.bulk',
  'backups.download', 'backups.import', 'backups.restore',
  'data.import', 'settings.security',
];

export const PERMISSIONS = { student: [], admin: ADMIN, superadmin: [...ADMIN, ...SUPERADMIN_ONLY] };

export const can = (user, permission) =>
  Object.hasOwn(PERMISSIONS, user?.role ?? '') && PERMISSIONS[user.role].includes(permission);
