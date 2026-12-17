# Backend con C# y .NET, de cero a profesional

Curso web en español, hecho con Astro. Requiere Node.js 22.23.4 o superior.

```bash
npm install
npm run dev       # desarrollo, en http://localhost:4400
npm run build     # genera el sitio estático en dist/
npm run preview   # sirve dist/
npm test          # pruebas del motor de progreso
npm run check:links   # enlaces, rutas y orden (después de build)
```

## Ejecutor de C# en el navegador

Las lecciones de C# sin paquetes externos tienen un editor para ejecutar el código. El compilador
está en `playground/` (.NET, WebAssembly) y **no se guarda en git**. Genéralo una vez, con el SDK de
.NET 10, antes de `npm run build`:

```bash
npm run build:playground   # crea public/playground/_framework (unos 33 MB; 9,6 MB con brotli)
npm run build
```

Sin ese paso el curso funciona igual, pero "Ejecutar" avisa de que falta el compilador.
Qué lecciones lo muestran: `src/data/runnable.js`. Al publicar, activa la compresión en el servidor.

## Dónde va el contenido

| Qué | Dónde |
| --- | --- |
| Temario (títulos y orden) | `src/data/course.js` |
| Lección | `src/content/lecciones/fase-N/leccion-M.astro`, usando `src/components/LessonBody.astro` |
| Examen | `src/content/examenes/fase-N.js`: `export default [{ q, options, answer, why }]` |
| Proyectos y glosario | `src/data/` |

`answer` es la posición (desde 0) de la opción correcta.
