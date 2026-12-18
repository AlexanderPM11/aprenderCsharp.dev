# Guía de contenido (arquitectura actual)

La referencia técnica completa está en [`docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md). Esta guía resume cómo se crea y edita contenido.

## Dónde vive el contenido

- **En ejecución:** base de datos SQLite (`courses`, `modules`, `lessons`, `questions`). Se edita desde `/admin/cursos`.
- **Semilla versionada:** `src/server/seed/fase-1.json` … `fase-8.json` y `src/server/seed/course.json`. Solo llena una base vacía; para cambios en una base existente usa el panel o la migración de contenido (`content.js`).
- **Fases actuales:** 8 fases y 47 lecciones:
  1. Introducción a la programación y C# desde cero (`inicio`)
  2. Lógica y fundamentos de C# (`logica`)
  3. POO y fundamentos .NET (`poo`)
  4. C# moderno, estructuras de datos e ingeniería de software (`1`)
  5. ASP.NET Core profesional (`2`)
  6. Datos y persistencia (`3`)
  7. Arquitectura y patrones (`4`)
  8. Calidad, DevOps y nube (`5`)

## Estructura de una fase (`fase-N.json`)

Cada archivo contiene un objeto con:

- `number`, `examKey`, `title`, `weeks`, `icon`, `description`.
- `project`: `name`, `description`, `objective`, `functionalRequirements[]`, `technicalRequirements[]`, `knowledge[]`, `instructions[]`, `criteria[]`, `expectedResult`.
- `lessons[]`: cada lección tiene `number`, `key` (`fase-N/leccion-M`), `title`, `short`, `icon`, `level` (`basico|intermedio|avanzado`), `objectives` (3), `explanation` (HTML saneado con al menos 2 diagramas `<figure class="diagram">`), `analogy`, `definition`, `code` (<= 25 líneas), `output`, `warning`, `diagram` (SVG/HTML), `runnable`, `quiz[]` y `exercise`.
- `exam[]`: banco de preguntas de examen (16 o 18 preguntas; la plataforma muestra 10 al azar).

## Reglas de redacción

- Español neutro, pensado para alguien que nunca programó.
- Cada término técnico se define antes de usarlo; cada lección se entiende por sí sola.
- C# 12/.NET 8+ en ejemplos; T-SQL para SQL Server.
- Ejemplos de código reales y verificados; salida esperada exacta si el código imprime.
- Diagramas SVG inline, accesibles (`role="img"`, `aria-label`), colores con variables CSS del tema y caption.
- Evaluaciones exigentes de análisis/aplicación; ver formato exacto en `odd/bank-guide.md`.
- Records de proyecto: los proyectos integradores se gestionan en `modules.project`; los proyectos de portafolio adicionales viven en `src/data/projects.js`.

## Validación y publicación

1. Edita desde el panel (`/admin/cursos`) o, si es semilla para una base vacía, el JSON correspondiente.
2. Para comprobar el banco: `node --test tests/bank.test.js` (necesita build si aplica a páginas).
3. Antes de terminar: `npm run build`, `npm test`, `npm run check:links`.
4. El contenido publicado se sirve desde la base de datos; los cambios no requieren tocar componentes.
