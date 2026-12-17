# Backend con C# y .NET, de cero a profesional

Curso web en español, hecho con Astro. Requiere Node.js 22.23.4 o superior.

```bash
npm install
npm run dev       # desarrollo, en http://localhost:4321
npm run build     # genera el sitio estático en dist/
npm run preview   # sirve dist/
npm test          # pruebas del motor de progreso
npm run check:links   # enlaces, rutas y orden (después de build)
```

## Dónde va el contenido

| Qué | Dónde |
| --- | --- |
| Temario (títulos y orden) | `src/data/course.js` |
| Lección | `src/content/lecciones/fase-N/leccion-M.astro`, usando `src/components/LessonBody.astro` |
| Examen | `src/content/examenes/fase-N.js`: `export default [{ q, options, answer, why }]` |
| Proyectos y glosario | `src/data/` |

`answer` es la posición (desde 0) de la opción correcta.
