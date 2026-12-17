// Fuente única del temario. Menú, índice, rutas y progreso salen de aquí.
export const COURSE_NAME = 'Backend con C# y .NET, de cero a profesional';

const phase = (number, title, weeks, description, titles) => ({
  number,
  title,
  weeks,
  description,
  path: `/fase-${number}`,
  examPath: `/fase-${number}/examen`,
  lessons: titles.map((t, i) => ({
    id: `fase-${number}/leccion-${i + 1}`,
    path: `/fase-${number}/leccion-${i + 1}`,
    phase: number,
    number: i + 1,
    title: t,
  })),
});

export const PHASES = [
  phase(1, 'Fundamentos de C# y programación', 'Semanas 1 a 3',
    'Aprende a pensar como programador y a escribir tus primeras piezas en C#.', [
      'C# moderno: valor vs referencia, struct vs class vs record, nullable reference types, pattern matching',
      'POO a fondo: encapsulamiento, herencia vs composición, polimorfismo, abstractas vs interfaces',
      'SOLID con un ejemplo propio de cada principio, y cuándo romperlos',
      'Colecciones y LINQ: IEnumerable vs IQueryable, ejecución diferida, complejidad de List, Dictionary, HashSet',
      'Delegados y eventos: Func/Action, lambdas, genéricos con restricciones',
      'Async/await: Task vs ValueTask, ConfigureAwait, deadlocks, CancellationToken, por qué no usar .Result',
      'Memoria: stack vs heap, garbage collector y generaciones, IDisposable y using',
      'Estructuras de datos y algoritmos: Big O, pilas, colas, árboles, grafos, búsqueda binaria, two pointers, hashing',
    ]),
  phase(2, 'ASP.NET Core profesional', 'Semanas 4 a 7',
    'Construye APIs (puertas de entrada a tu programa) seguras y fáciles de vigilar.', [
      'Pipeline: middleware, orden de ejecución, filtros, Program.cs y hosting',
      'Inyección de dependencias: Singleton, Scoped, Transient y captive dependency',
      'Minimal APIs vs Controllers, versionado, FluentValidation, ProblemDetails',
      'Configuración: appsettings, Options pattern, secretos y variables de entorno',
      'Seguridad: autenticación vs autorización, JWT y refresh tokens, OAuth 2.0 y OIDC, políticas, CORS, OWASP Top 10, rate limiting',
      'REST bien hecho: verbos, códigos HTTP, idempotencia, paginación, filtrado',
      'Observabilidad: Serilog, logs estructurados, correlation id, health checks, OpenTelemetry',
    ]),
  phase(3, 'Datos y persistencia', 'Semanas 8 a 10',
    'Guarda información para que no se pierda y recupérala rápido.', [
      'SQL Server a fondo: joins, índices clustered vs non-clustered, planes de ejecución, stored procedures, aislamiento, deadlocks',
      'EF Core: tracking vs no tracking, migraciones, lazy vs eager loading, N+1, concurrencia optimista con RowVersion',
      'Dapper para consultas de alto rendimiento y cuándo preferirlo a EF',
      'Normalización (1FN a 3FN) y cuándo desnormalizar',
      'Caché: IMemoryCache, Redis, cache-aside e invalidación',
      'NoSQL básico: MongoDB o Cosmos DB y cuándo elegirlo frente a SQL',
    ]),
  phase(4, 'Arquitectura y patrones', 'Semanas 11 a 14',
    'Organiza el código para que crezca sin volverse un enredo.', [
      'Clean Architecture y hexagonal: Domain, Application, Infrastructure, API',
      'DDD táctico: entidades, value objects, agregados, eventos de dominio',
      'CQRS con MediatR, Repository y Unit of Work (y sus críticas)',
      'Patrones de diseño: Factory, Strategy, Decorator, Adapter, Observer, Singleton',
      'Mensajería: RabbitMQ o Azure Service Bus con MassTransit, Outbox, consistencia eventual',
      'Microservicios vs monolito modular: API Gateway (YARP), Polly (retry, circuit breaker, timeout)',
      'Background jobs: BackgroundService, Hangfire o Quartz',
      'Tiempo real: SignalR',
    ]),
  phase(5, 'Calidad, DevOps y nube', 'Semanas 15 a 17',
    'Prueba, empaqueta y publica tus programas en internet.', [
      'Testing: pirámide, xUnit, Moq o NSubstitute, FluentAssertions, WebApplicationFactory, Testcontainers, TDD básico',
      'Docker avanzado: multi-stage builds, compose con varios servicios, imágenes pequeñas',
      'CI/CD: GitHub Actions o Azure DevOps (build, tests, análisis, despliegue)',
      'Azure: App Service, Azure SQL, Key Vault, Blob Storage, Application Insights (meta opcional: AZ-204)',
      'Rendimiento: BenchmarkDotNet, profiling, compresión de respuestas',
      'Git profesional: GitFlow vs trunk-based, rebase vs merge, code reviews',
    ]),
];

export const LESSONS = PHASES.flatMap((p) => p.lessons);
export const PASS_SCORE = 70;
