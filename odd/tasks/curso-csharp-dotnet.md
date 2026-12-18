# Curso «Backend con C# y .NET, de cero a profesional» — estado actual

> Documento de trabajo actualizado. La **fuente de verdad técnica** es [`docs/ARCHITECTURE.md`](../../docs/ARCHITECTURE.md). El historial de peticiones originales se conserva más abajo como contexto.

## Estado actual

- Stack: Astro 7 SSR (`@astrojs/node`), JavaScript/TypeScript en cliente, `node:sqlite`, Node >= 22.23.4.
- Contenido: **8 fases, 47 lecciones**, 8 proyectos integradores de fase y 4 proyectos de portafolio.
  - Fases 1–3: Introducción a la programación y C# desde cero (`inicio`), Lógica y fundamentos de C# (`logica`), POO y fundamentos .NET (`poo`).
  - Fases 4–8: antiguas fases 1–5 renumeradas, conservando `examKey` `1`–`5`: C# moderno…, ASP.NET Core profesional, Datos y persistencia, Arquitectura y patrones, Calidad/DevOps/nube.
- Evaluaciones: tipos `choice`, `case`, `multi`, `truefalse`, `bug`, `analysis`, `output`, `order`, `problem`, `code`; banco en base de datos y semilla en `src/server/seed/fase-1.json`…`fase-8.json`.
- Niveles (`basico|intermedio|avanzado`) y proyectos integradores por fase en base de datos (`lessons.level`, `modules.project`).
- Migración de contenido reversible v1↔v2 con auditoría en `content_migrations`; esquema actual `SCHEMA_VERSION = 8`.
- Panel `/admin`: usuarios/roles, cursos/contenido, certificados (edición de diseño + vista previa PDF), copias cifradas, importación/exportación, auditoría y ajustes.
- Certificados PDF verificables con edición de textos/firma/logo/color y crédito de desarrollo con enlace a GitHub.
- Entrevistas técnicas con IA por fase (opcionales y complementarias): prompts contextuales, intentos con estados (`in_progress`, `completed`, `abandoned`, `expired`), informes con evidencias y resultados diferenciados como autodeclarados/no verificados; ver `docs/ARCHITECTURE.md` §6.
- Producción: `https://aprendecsharp.apolanco.com` en Dokploy (build Dockerfile desde `main`, volumen `/data`, `PUBLIC_URL=https://aprendecsharp.apolanco.com`).
- Pruebas: `npm test` (251+ pruebas), `npm run build`, `npm run check:links`.

## Documentación vigente

- Arquitectura y datos: [`docs/ARCHITECTURE.md`](../../docs/ARCHITECTURE.md)
- Guía para agentes: [`AGENTS.md`](../../AGENTS.md)
- Operación/despliegue: [`README.md`](../../README.md)
- Contenido y banco: `odd/content-guide.md`, `odd/bank-guide.md`

## Contexto histórico

El curso nació como un entregable inicial de 5 fases y 35 lecciones; esa etapa quedó superada por la ampliación a 8 fases/47 lecciones y la migración de contenido v2. Las peticiones originales se conservan en el historial de commits y decisiones del proyecto; para trabajar hoy usa exclusivamente `docs/ARCHITECTURE.md` y `AGENTS.md`.
