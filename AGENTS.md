# Guía para agentes y desarrolladores

**Fuente de verdad técnica:** lee primero [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Si algo en otro documento contradice a ese archivo, prevalece `docs/ARCHITECTURE.md`.

## Comandos esenciales

```bash
npm run build          # Astro SSR a dist/
npm test               # node:test; ejecutar después de build (puerto 4400 reservado para uso local)
npm run check:links    # requiere build; valida enlaces, títulos y orden del índice
npm run dev            # Astro dev en puerto 4400
npm run build:playground
```

## Reglas del repositorio

- **Contenido**: la base de datos es la fuente en ejecución. `src/server/seed/fase-1.json` … `fase-8.json` solo siembran bases vacías y alimentan la migración de contenido v1→v2. No edites la semilla esperando cambiar una base existente: usa el panel o una migración de contenido.
- **Esquema**: las migraciones publicadas de `src/server/db.js` no se editan. Añade una migración nueva al final y actualiza `SCHEMA_VERSION`.
- **Contenido actual**: 8 fases, 47 lecciones. Las fases 4–8 conservan `examKey` `1`–`5`; las fases 1–3 usan `inicio`, `logica`, `poo`.
- **Evaluaciones**: las respuestas viven solo en el servidor; nunca se envían al navegador antes de aprobar. Los tipos válidos están en `content.validateQuestion` y la calificación en `service.js`.
- **Entrevistas técnicas con IA**: son complementarias y opcionales. Un informe pegado por el estudiante se guarda siempre como `external_agent` + `verified=0` (autodeclarado, no verificado). No presentes notas externas como certificación oficial. La única vía prevista para marcar una evaluación como verificada es `submitVerifiedEvaluation` desde backend/revisión manual. No expongas esa vía directamente al estudiante.
- **Progreso y certificados**: no cambies las reglas de finalización de lecciones, exámenes ni emisión de certificados para acomodar funciones complementarias.
- **Seguridad**: toda operación de estudiante o panel se valida en backend; permisos en `permissions.js`; CSRF y confirmación reforzada vía `route()`; secretos solo en variables de entorno.
- **Pruebas**: no uses `data/` ni el puerto 4400 en tests; usa `tests/helpers/server.js` y carpetas temporales. Toda funcionalidad nueva debe tener pruebas unitarias y/o web y pasar `npm test` y `npm run check:links`.
- **Documentación**: `docs/ARCHITECTURE.md` es la única referencia técnica. `README.md` cubre operación/despliegue. `odd/bank-guide.md` y `odd/content-guide.md` describen el formato actual de contenido. `odd/tasks/` y `odd/admin-design.md` son históricos.
- **Dominio de producción**: `https://aprendecsharp.apolanco.com`; Dokploy despliega desde `main` con `PUBLIC_URL=https://aprendecsharp.apolanco.com`.
