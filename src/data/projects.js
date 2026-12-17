// Los 4 proyectos del temario. Cada requisito es una casilla del checklist.
const COMMON = [
  'README con diagrama de arquitectura y arranque con "docker compose up" (un solo comando que enciende todo).',
  '70% de cobertura (parte del código revisada por pruebas) en la capa de aplicación.',
  'Pruebas de integración (prueban varias piezas juntas) en los flujos críticos.',
  'Swagger/OpenAPI: documentación de la API que se puede probar desde el navegador.',
  'Errores con ProblemDetails (formato estándar de errores) y logs estructurados (registros fáciles de buscar).',
  'DECISIONS.md con 3 a 5 decisiones del tipo "elegí X en lugar de Y porque…".',
];

const project = (id, title, description, stack, phases, specific) => ({
  id, title, description, stack, phases,
  requirements: [...specific, ...COMMON].map((text, i) => ({ id: `${id}:${i}`, text })),
});

export const PROJECTS = [
  project('banco', 'Core bancario simplificado',
    'El corazón de un banco pequeño: cuentas, depósitos, retiros, transferencias y estados de cuenta.',
    ['ASP.NET Core', 'EF Core', 'SQL Server', 'JWT', 'xUnit'], [1, 2, 3], [
      'Cuentas, depósitos, retiros, transferencias y estados de cuenta.',
      'Transacciones: una transferencia se hace completa o no se hace.',
      'Concurrencia: dos operaciones a la vez no dañan el saldo.',
      'Idempotencia: repetir la misma petición no cobra dos veces.',
      'Usar el tipo decimal para el dinero.',
      'Auditoría: queda registro de quién hizo qué y cuándo.',
    ]),
  project('telecom', 'Recargas y facturación telecom',
    'Un sistema de telefonía: planes, recargas, consumo y facturación mensual.',
    ['Clean Architecture', 'MediatR', 'Redis', 'Hangfire', 'Dapper'], [3, 4], [
      'Planes, recargas, consumo y facturación mensual.',
      'Código separado en capas.',
      'Caché: guardar respuestas usadas a menudo para responder rápido.',
      'Jobs programados: tareas que se ejecutan solas a una hora.',
      'Reportes escritos en SQL.',
    ]),
  project('pagos', 'Pagos y notificaciones con microservicios',
    'Varios programas pequeños que se avisan entre sí: órdenes, pagos y notificaciones por eventos.',
    ['RabbitMQ + MassTransit', 'YARP', 'Polly', 'Outbox', 'OpenTelemetry', 'SignalR'], [4, 5], [
      'Órdenes, pagos y notificaciones comunicados por eventos (avisos de que algo pasó).',
      'Consistencia eventual: los datos se ponen de acuerdo un momento después.',
      'Reintentos cuando algo falla.',
      'Trazas: seguir una petición a través de todos los servicios.',
    ]),
  project('portal', 'Portal de servicios al contribuyente',
    'Un portal de impuestos: registro, comprobantes tipo NCF (número de comprobante fiscal) y validación de RNC (registro nacional de contribuyente).',
    ['Identity + OIDC', 'Azure', 'GitHub Actions', 'Testcontainers'], [2, 5], [
      'Registro, comprobantes tipo NCF y validación de RNC.',
      'Proteger contra los riesgos de la lista OWASP.',
      'Rate limiting: limitar cuántas peticiones puede hacer alguien.',
      'Secretos guardados en Key Vault (caja fuerte en la nube).',
      'CI/CD: probar y publicar de forma automática.',
    ]),
];
