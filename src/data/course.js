// Fuente única del temario. Menú, índice, rutas y progreso salen de aquí.
export const COURSE_NAME = 'Backend con C# y .NET, de cero a profesional';

const phase = (number, title, weeks, icon, description, entries) => ({
  icon,
  number,
  title,
  weeks,
  description,
  path: `/fase-${number}`,
  examPath: `/fase-${number}/examen`,
  lessons: entries.map(([title, short, icon], i) => ({
    id: `fase-${number}/leccion-${i + 1}`,
    path: `/fase-${number}/leccion-${i + 1}`,
    phase: number,
    number: i + 1,
    title,
    short,
    icon,
  })),
});

export const PHASES = [
  phase(1, 'Fundamentos de C# y programación', 'Semanas 1 a 3', 'braces',
    'Tus primeros pasos en C#.', [
      ['C# moderno: valor vs referencia, struct vs class vs record, nullable reference types, pattern matching', 'Tipos y C# moderno', 'types'],
      ['POO a fondo: encapsulamiento, herencia vs composición, polimorfismo, abstractas vs interfaces', 'Programación con objetos', 'cube'],
      ['SOLID con un ejemplo propio de cada principio, y cuándo romperlos', 'Principios SOLID', 'check'],
      ['Colecciones y LINQ: IEnumerable vs IQueryable, ejecución diferida, complejidad de List, Dictionary, HashSet', 'Colecciones y LINQ', 'list'],
      ['Delegados y eventos: Func/Action, lambdas, genéricos con restricciones', 'Delegados y eventos', 'bolt'],
      ['Async/await: Task vs ValueTask, ConfigureAwait, deadlocks, CancellationToken, por qué no usar .Result', 'Async y await', 'clock'],
      ['Memoria: stack vs heap, garbage collector y generaciones, IDisposable y using', 'Memoria', 'chip'],
      ['Estructuras de datos y algoritmos: Big O, pilas, colas, árboles, grafos, búsqueda binaria, two pointers, hashing', 'Algoritmos y datos', 'tree'],
    ]),
  phase(2, 'ASP.NET Core profesional', 'Semanas 4 a 7', 'flow',
    'APIs seguras para tus programas.', [
      ['Pipeline: middleware, orden de ejecución, filtros, Program.cs y hosting', 'Pipeline y middleware', 'flow'],
      ['Inyección de dependencias: Singleton, Scoped, Transient y captive dependency', 'Inyección de dependencias', 'plug'],
      ['Minimal APIs vs Controllers, versionado, FluentValidation, ProblemDetails', 'APIs y validación', 'braces'],
      ['Configuración: appsettings, Options pattern, secretos y variables de entorno', 'Configuración', 'sliders'],
      ['Seguridad: autenticación vs autorización, JWT y refresh tokens, OAuth 2.0 y OIDC, políticas, CORS, OWASP Top 10, rate limiting', 'Seguridad', 'lock'],
      ['REST bien hecho: verbos, códigos HTTP, idempotencia, paginación, filtrado', 'REST bien hecho', 'arrows'],
      ['Observabilidad: Serilog, logs estructurados, correlation id, health checks, OpenTelemetry', 'Observabilidad', 'eye'],
    ]),
  phase(3, 'Datos y persistencia', 'Semanas 8 a 10', 'database',
    'Guardar y consultar datos.', [
      ['SQL Server a fondo: joins, índices clustered vs non-clustered, planes de ejecución, stored procedures, aislamiento, deadlocks', 'SQL Server', 'database'],
      ['EF Core: tracking vs no tracking, migraciones, lazy vs eager loading, N+1, concurrencia optimista con RowVersion', 'EF Core', 'layers'],
      ['Dapper para consultas de alto rendimiento y cuándo preferirlo a EF', 'Dapper', 'gauge'],
      ['Normalización (1FN a 3FN) y cuándo desnormalizar', 'Normalización', 'table'],
      ['Caché: IMemoryCache, Redis, cache-aside e invalidación', 'Caché', 'bolt'],
      ['NoSQL básico: MongoDB o Cosmos DB y cuándo elegirlo frente a SQL', 'NoSQL', 'doc'],
    ]),
  phase(4, 'Arquitectura y patrones', 'Semanas 11 a 14', 'layers',
    'Código que crece sin enredos.', [
      ['Clean Architecture y hexagonal: Domain, Application, Infrastructure, API', 'Clean Architecture', 'layers'],
      ['DDD táctico: entidades, value objects, agregados, eventos de dominio', 'DDD táctico', 'cube'],
      ['CQRS con MediatR, Repository y Unit of Work (y sus críticas)', 'CQRS y repositorios', 'arrows'],
      ['Patrones de diseño: Factory, Strategy, Decorator, Adapter, Observer, Singleton', 'Patrones de diseño', 'puzzle'],
      ['Mensajería: RabbitMQ o Azure Service Bus con MassTransit, Outbox, consistencia eventual', 'Mensajería', 'mail'],
      ['Microservicios vs monolito modular: API Gateway (YARP), Polly (retry, circuit breaker, timeout)', 'Microservicios', 'grid'],
      ['Background jobs: BackgroundService, Hangfire o Quartz', 'Tareas en segundo plano', 'clock'],
      ['Tiempo real: SignalR', 'Tiempo real', 'signal'],
    ]),
  phase(5, 'Calidad, DevOps y nube', 'Semanas 15 a 17', 'cloud',
    'Probar y publicar en internet.', [
      ['Testing: pirámide, xUnit, Moq o NSubstitute, FluentAssertions, WebApplicationFactory, Testcontainers, TDD básico', 'Pruebas', 'flask'],
      ['Docker avanzado: multi-stage builds, compose con varios servicios, imágenes pequeñas', 'Docker', 'box'],
      ['CI/CD: GitHub Actions o Azure DevOps (build, tests, análisis, despliegue)', 'CI/CD', 'loop'],
      ['Azure: App Service, Azure SQL, Key Vault, Blob Storage, Application Insights (meta opcional: AZ-204)', 'Azure', 'cloud'],
      ['Rendimiento: BenchmarkDotNet, profiling, compresión de respuestas', 'Rendimiento', 'gauge'],
      ['Git profesional: GitFlow vs trunk-based, rebase vs merge, code reviews', 'Git profesional', 'branch'],
    ]),
];

export const LESSONS = PHASES.flatMap((p) => p.lessons);
export const PASS_SCORE = 70;
