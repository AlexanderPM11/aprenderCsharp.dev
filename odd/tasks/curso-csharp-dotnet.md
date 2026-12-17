# Feature: curso web "Backend con C# y .NET, de cero a profesional"

Stack: Astro 7 (static), vanilla JS. Not a git repo (no commits). Delivery: ask-on-risk. Tests: `npm test` (node:test) + `npm run build` + `npm run check:links`.
Engram mirror: PENDING (memory tools unavailable in this session).

## Specs

- S1 Structure (L1 "Estructura de la web" 1-8 and "Página de referencia"), with S7 overriding single-file and hash routes.
- S2 Curriculum: titles, weeks, order and projects exactly as in L1 "Temario (usa estos datos tal cual)". 8+7+6+8+6 = 35 lessons.
- S3 Progress: "Guarda el progreso (lecciones completadas, notas) en localStorage dentro de try/catch. Si no está disponible, la web debe seguir funcionando sin guardar." Exam: 10 questions, unlocks after all phase lessons, "nota mínima para aprobar es 70%". Certificate after passing the 5 exams, with print / save as PDF.
- S4 Lesson content per L1 sections a-i and "Reglas de contenido" (C# 12, .NET 8, T-SQL, code max 25 lines).
- S5 Stages: "1) estructura, navegación y motor de progreso; 2) una fase por iteración ... Espera mi confirmación antes de pasar a la siguiente fase."
- S6 Accessibility and design: lang="es", responsive, contrast, visible focus, inline SVG, no external images; light/dark following system preference.
- S7 (L2, L3) Astro, one page per lesson: /fase-1/leccion-1.

Assumptions: total percent = (completed lessons + passed exams) / 40. Error report form copies the text (no destination given).

## Tasks

- [x] T1 Stage 1: structure, navigation, progress engine. S1-S3, S5-S7. inline. done, no commit (no git). RED: tests failed (missing modules); GREEN: 9/9, build 47 pages, check:links OK, browser smoke OK.
- [x] T2 Phase 1 content (8 lessons, exam). S4. delegated (parallel writer).
- [x] T3 Phase 2 content. S4. delegated (parallel writer).
- [x] T4 Phase 3 content. S4. delegated (parallel writer).
- [x] T5 Phase 4 content. S4. delegated (parallel writer).
- [x] T6 Phase 5 content. S4. delegated (parallel writer).

## Log

L1 (original request, verbatim):

> Eres un desarrollador front-end senior y diseñador instruccional. Vas a construir un curso web de autoaprendizaje en español, pensado para cualquier persona, incluso alguien que nunca ha programado.
> ## Entregable
> - Un único archivo index.html con HTML, CSS y JavaScript vanilla (sin frameworks), listo para abrir en el navegador.
> - Idioma lang="es". Diseño responsivo (móvil y escritorio) y accesible (contraste suficiente, foco visible, botones con texto claro).
> - Diagramas hechos en SVG inline. No cargues imágenes externas.
> - Trabaja por etapas: 1) estructura, navegación y motor de progreso; 2) una fase por iteración con todas sus lecciones, exámenes y quizzes. Espera mi confirmación antes de pasar a la siguiente fase.
> ## Nombre y propósito
> Curso: "Backend con C# y .NET, de cero a profesional".
> Objetivo: que el lector entienda cada concepto con claridad, sin requisitos previos, y termine con proyectos reales para su portafolio.
> ## Temario (usa estos datos tal cual)
> Fase 1. Fundamentos de C# y programación (Semanas 1 a 3, 8 lecciones)
> 1. C# moderno: valor vs referencia, struct vs class vs record, nullable reference types, pattern matching
> 2. POO a fondo: encapsulamiento, herencia vs composición, polimorfismo, abstractas vs interfaces
> 3. SOLID con un ejemplo propio de cada principio, y cuándo romperlos
> 4. Colecciones y LINQ: IEnumerable vs IQueryable, ejecución diferida, complejidad de List, Dictionary, HashSet
> 5. Delegados y eventos: Func/Action, lambdas, genéricos con restricciones
> 6. Async/await: Task vs ValueTask, ConfigureAwait, deadlocks, CancellationToken, por qué no usar .Result
> 7. Memoria: stack vs heap, garbage collector y generaciones, IDisposable y using
> 8. Estructuras de datos y algoritmos: Big O, pilas, colas, árboles, grafos, búsqueda binaria, two pointers, hashing
> Fase 2. ASP.NET Core profesional (Semanas 4 a 7, 7 lecciones)
> 1. Pipeline: middleware, orden de ejecución, filtros, Program.cs y hosting
> 2. Inyección de dependencias: Singleton, Scoped, Transient y captive dependency
> 3. Minimal APIs vs Controllers, versionado, FluentValidation, ProblemDetails
> 4. Configuración: appsettings, Options pattern, secretos y variables de entorno
> 5. Seguridad: autenticación vs autorización, JWT y refresh tokens, OAuth 2.0 y OIDC, políticas, CORS, OWASP Top 10, rate limiting
> 6. REST bien hecho: verbos, códigos HTTP, idempotencia, paginación, filtrado
> 7. Observabilidad: Serilog, logs estructurados, correlation id, health checks, OpenTelemetry
> Fase 3. Datos y persistencia (Semanas 8 a 10, 6 lecciones)
> 1. SQL Server a fondo: joins, índices clustered vs non-clustered, planes de ejecución, stored procedures, aislamiento, deadlocks
> 2. EF Core: tracking vs no tracking, migraciones, lazy vs eager loading, N+1, concurrencia optimista con RowVersion
> 3. Dapper para consultas de alto rendimiento y cuándo preferirlo a EF
> 4. Normalización (1FN a 3FN) y cuándo desnormalizar
> 5. Caché: IMemoryCache, Redis, cache-aside e invalidación
> 6. NoSQL básico: MongoDB o Cosmos DB y cuándo elegirlo frente a SQL
> Fase 4. Arquitectura y patrones (Semanas 11 a 14, 8 lecciones)
> 1. Clean Architecture y hexagonal: Domain, Application, Infrastructure, API
> 2. DDD táctico: entidades, value objects, agregados, eventos de dominio
> 3. CQRS con MediatR, Repository y Unit of Work (y sus críticas)
> 4. Patrones de diseño: Factory, Strategy, Decorator, Adapter, Observer, Singleton
> 5. Mensajería: RabbitMQ o Azure Service Bus con MassTransit, Outbox, consistencia eventual
> 6. Microservicios vs monolito modular: API Gateway (YARP), Polly (retry, circuit breaker, timeout)
> 7. Background jobs: BackgroundService, Hangfire o Quartz
> 8. Tiempo real: SignalR
> Fase 5. Calidad, DevOps y nube (Semanas 15 a 17, 6 lecciones)
> 1. Testing: pirámide, xUnit, Moq o NSubstitute, FluentAssertions, WebApplicationFactory, Testcontainers, TDD básico
> 2. Docker avanzado: multi-stage builds, compose con varios servicios, imágenes pequeñas
> 3. CI/CD: GitHub Actions o Azure DevOps (build, tests, análisis, despliegue)
> 4. Azure: App Service, Azure SQL, Key Vault, Blob Storage, Application Insights (meta opcional: AZ-204)
> 5. Rendimiento: BenchmarkDotNet, profiling, compresión de respuestas
> 6. Git profesional: GitFlow vs trunk-based, rebase vs merge, code reviews
> Proyectos (sección aparte, 4 proyectos)
> 1. Core bancario simplificado. Cuentas, depósitos, retiros, transferencias, estados de cuenta. ASP.NET Core, EF Core, SQL Server, JWT, xUnit. Practica: transacciones, concurrencia, idempotencia, decimal para dinero, auditoría. Fases 1 a 3.
> 2. Recargas y facturación telecom. Planes, recargas, consumo, facturación mensual. Clean Architecture, MediatR, Redis, Hangfire, Dapper. Practica: capas, caché, jobs programados, reportes SQL. Fases 3 y 4.
> 3. Pagos y notificaciones con microservicios. Órdenes, pagos y notificaciones por eventos. RabbitMQ + MassTransit, YARP, Polly, Outbox, OpenTelemetry, SignalR. Practica: consistencia eventual, reintentos, trazas. Fases 4 y 5.
> 4. Portal de servicios al contribuyente. Registro, comprobantes tipo NCF, validación de RNC. Identity + OIDC, Azure, GitHub Actions, Testcontainers. Practica: OWASP, rate limiting, Key Vault, CI/CD. Fases 2 y 5.
> Requisitos de cada proyecto: README con diagrama de arquitectura y "docker compose up"; 70% de cobertura en la capa de aplicación y pruebas de integración en flujos críticos; Swagger/OpenAPI, errores con ProblemDetails y logs estructurados; DECISIONS.md con 3 a 5 decisiones del tipo "elegí X en lugar de Y porque…".
> ## Estructura de la web
> 1. Cabecera con el nombre del curso, enlace "Saltar al contenido" y barra de progreso global.
> 2. Menú lateral con las 5 fases. Cada fase muestra número, semanas, cantidad de lecciones y una descripción breve. En móvil, se despliega.
> 3. Cada lección es una vista propia, con ruta por hash (por ejemplo #/fase-1/leccion-1). Cada una incluye, en este orden: a. "Qué vas a aprender" (3 objetivos en lenguaje sencillo). b. Explicación en lenguaje cotidiano, sin jerga sin definir. c. Analogía de la vida diaria. d. Definición técnica en una sola frase. e. Ejemplo de código con comentarios en español y botón "Copiar". Máximo 25 líneas. Si aplica, muestra la salida esperada. f. Diagrama SVG cuando el tema tenga estructura (flujo, capas, relaciones o comparaciones). g. "Cuidado:" con un error común. h. Mini quiz de 2 a 3 preguntas con retroalimentación inmediata y una explicación de por qué la respuesta correcta lo es. i. Botón "Marcar como completada", y botones de anterior y siguiente.
> 4. Al final de cada fase, un examen de 10 preguntas de opción múltiple. Se desbloquea al completar todas las lecciones de la fase, y la nota mínima para aprobar es 70%.
> 5. Página de progreso: lecciones completadas, notas de exámenes, porcentaje total y botón para reiniciar.
> 6. Página de proyectos: cada proyecto con descripción, stack, lista de requisitos como checklist y enlace a sus fases recomendadas.
> 7. Glosario con todos los términos técnicos del temario (Big O, DI, JWT, OIDC, Outbox, etc.), con búsqueda por texto.
> 8. Modo claro y oscuro, siguiendo la preferencia del sistema, con un botón para cambiarlo.
> ## Reglas de contenido
> - Frases cortas, una idea por párrafo. Ningún término técnico sin definirse antes.
> - No asumas que el lector sabe programar, SQL o inglés técnico. Traduce o explica los términos en inglés la primera vez.
> - Usa C# 12 y .NET 8 en los ejemplos y T-SQL para SQL Server.
> - Cada tema debe poder entenderse por sí solo. Si un tema pide demasiada teoría, sepáralo en dos lecciones e indícalo.
> - Cuando algo tenga ventajas y desventajas (EF vs Dapper, GitFlow vs trunk-based), presenta ambas con un criterio para elegir.
> ## Progreso y calidad
> - Guarda el progreso (lecciones completadas, notas) en localStorage dentro de try/catch. Si no está disponible, la web debe seguir funcionando sin guardar.
> - Código limpio, comentado y sin dependencias externas, salvo CDN opcionales.
> - Antes de entregar, revisa que todos los enlaces internos, rutas y el orden de lecciones coincidan con el temario.
> ## Página de referencia: aprendesql.dev
> Usa aprendesql.dev como referencia de estructura. No copies su contenido, su logotipo ni sus colores.
> Estructura a replicar:
> - Arriba: enlace "Saltar al contenido" para navegación con teclado, y una barra superior con el nombre del curso y un indicador de estado del progreso.
> - Página principal: un índice numerado con todos los elementos del curso. Las lecciones llevan el prefijo "→" y los exámenes aparecen intercalados al final de cada bloque.
> - Bloques: cada bloque muestra su número, la cantidad de lecciones, el título, una descripción breve y la lista de enlaces a sus lecciones.
> - Pie de página con enlaces a herramientas de apoyo (en este curso: un glosario y un formulario para reportar errores).
> - Tema claro por defecto, con modo oscuro disponible.
> - Exámenes al final de cada bloque. Al completarlos se desbloquea un certificado descargable en PDF.
> Adaptaciones para este curso: Los bloques son las 5 fases. Hay 35 lecciones, un examen por fase y los 4 proyectos en una página aparte. El índice principal muestra las 5 fases con sus lecciones y exámenes intercalados. El progreso se guarda en el navegador (localStorage), sin cuenta de usuario. El certificado se genera en pantalla al aprobar los 5 exámenes, con un botón para imprimirlo o guardarlo como PDF.

L2 (2026-12-17, verbatim): "Antes de hacer nada, recuerda que el stack va a hacer en astro"
L3 (2026-12-17): user chose "Páginas por lección": normal Astro project, URLs like /fase-1/leccion-1, vanilla JS, needs a server or hosting.
L5 (2026-12-17, verbatim): "Implementa todas las fases y luego, sube los cambios y me pasa la url de ejecucion local". Supersedes the per-phase wait in S5. git init done, stage 1 = 8cf8881. No remote: ask for the push destination. T2-T6 delegated to 5 parallel writers (trigger: independent units, disjoint surfaces); guide odd/content-guide.md; tests/content.test.js RED 40 fail / 9 pass.
L4 (2026-12-17): T1 verified. Fixed mobile header overflow. Not exercised: quiz and exam grading in the browser (no content yet), print output. npm audit: moderate advisory in css-what via astro/svgo (build time). Next: wait for user confirmation, then T2.
L6 (2026-12-17): all phases written. Seam check: build 47 pages, npm test 49/49, check:links OK, 46 pages with no horizontal overflow at 375px, quiz and exam grading work. Not done: full proofreading, print output. Push pending: no remote given.
L7 (2026-12-17, verbatim): "https://www.aprendesql.dev/ Usa un diseno como esta pagina, no me gusto el que hciiste". Redesigned (layout and style only; own name, mark, content, teal accent). build OK, npm test 49/49, check:links OK, 375px no overflow. Push of this change pending user.
L8 (2026-12-17, verbatim): "El sidebar siempre debe estar abierto en pc. Ademas cada punto, ponle la descripcion mas coroto y algunos iconos para que se vea mas bonito". Done: fixed sidebar >=48rem, short labels and icons; port 4400 (4321 taken by another project's container). build, 49/49, check:links, no overflow 768/375. Push pending user.
L9 (2026-12-17, verbatim): "agregue mas diagramas [...] que esas ilustraciones tambien las vaya colocando durante el transcurso [...] que tan dificil o complicado seria integrar una especie de playwright o play background donde se puedan ejecutar los ejemplos?"
L10 (verbatim): "Si, Termianndo lo diagrams e implementa lo siguiente. Hhaz todo eso y lluego me dice cuando este todo listo y probado por favor." Done: 188 diagrams, text review by the phase writers, in-browser runner (playground/, option recommended) on 11 lessons. build, npm test 50/50, check:links, SVG geometry and 375px OK, 11/11 outputs match, compile error/exception/infinite loop handled. Not tested: real phone, deployed hosting. Push pending user.
L11 (2026-12-17, verbatim): "La idea del Playground, es que yo puedo ejecutar y tambien modificar el codigo". Done: the lesson example itself is now the editor (11 lessons). 50/50, check:links, real typing + run shows modified output. Push pending user.
L12 (2026-12-17, verbatim): "Ponlo que yo puedo abrir como en otra pantalla en grande". Done: /playground full-width page and 'Abrir en grande' popup carrying the current code. RED 1 fail, GREEN 51/51, check:links 48 pages, 1920 and 375 OK. Popup on a second monitor not tested. Push pending user.
L13 (2026-12-17, verbatim): "Mejora el diseno @image.png  del editor. Que se parezca a visual studio code. Ademas, debe abrir en una ventana, no abrir otro navegaodr". Done: VS Code style editor (line numbers, own highlighter, terminal, status bar), enlarges as a modal window in the same page; popup removed. RED 2 fail, GREEN 54/54; browser: aligned, modal, Esc, error line, 375px OK. Push pending user.

## Feature 2: accounts, server-side assessments, certificate (branch feat/accounts-assessments)
S8 Certificate auto-issued on full completion: student name, course, date, unique verification id; view and download PDF.
S9 Much harder per-lesson evaluations and exams: analysis/application; choice, true/false with justification, cases, exercises.
S10 A lesson cannot be completed with pending requirements (quiz passed, exercise solved); button locked; show what is missing; no bypass by navigation, reload or direct API calls.
S11 Progress depends on real activity; certificate only with all lessons and exams approved. Enforced in UI AND backend; keep existing features.
Decisions: email+password accounts (user choice), Astro node adapter + node:sqlite, pages stay prerendered, answers server-only, lesson pass 4/5, exercise exact, exam 70%. Old localStorage progress is not trusted.
T7 bank (5 writers) | T8 backend + tests (inline) | T9 UI (inline) | T10 verification.
L14 (verbatim request): "Generación de certificados [...] Mayor dificultad en ejercicios y evaluaciones [...] Control obligatorio de finalización de lecciones [...] Validación del progreso [...] Antes de implementar, revisa el funcionamiento actual [...] No elimines funcionalidades [...] estas reglas se apliquen tanto en la interfaz como en el backend. La validación debe ser obligatoria y segura, no simplemente visual."
L15 user chose "Cuentas con correo (Recommended)".
L16 (2026-12-17): T7-T9 done. 61/61, check:links 50 pages, browser: register, blocked button, grading, 409 on forced completion, certificate, verification, PDF, 375px. Fixed $$ bug in ui.js found in browser. Next: independent verifier (high risk item 2), push pending user.
L17 (2026-12-17): user approved the account form proposal ("Si"). Done: centered card with tabs, icons, password toggle, length hint, inline errors. 64/64; browser: error, tabs, redirect back to lesson, fits 700px. Push pending user.
