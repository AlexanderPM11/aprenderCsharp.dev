# Backend con C# y .NET, de cero a profesional

Curso web en español, hecho con Astro. Requiere Node.js 22.23.4 o superior y, para el ejecutor de C#, el SDK de .NET 10.

```bash
npm install
npm run build:playground   # una vez: compilador de C# para el navegador (unos 33 MB, no va a git)
npm run build
npm run preview            # http://localhost:4400
npm test                   # después de build
npm run check:links        # después de build
```

`npm run dev` sirve para desarrollar. En un servidor real: `npm run build` y `npm start`.

## Cuentas, evaluaciones y certificado

- Las páginas son estáticas. La API (`src/pages/api`), la verificación de certificados y las reglas
  (`src/server`) se ejecutan en el servidor: **hace falta un hosting con Node**, no solo archivos.
- Los datos viven en SQLite (`data/course.db`). Haz copias de ese archivo.
- Una lección se completa al aprobar su evaluación (4 de 5) y resolver su ejercicio. El examen de fase
  se abre con todas sus lecciones (aprobado: 70%). El certificado se emite solo al completar todo.
- Las respuestas están en `src/server/bank/` y nunca se envían al navegador antes de aprobar.

| Variable | Uso | Por defecto |
| --- | --- | --- |
| `DATABASE_PATH` | archivo de la base de datos | `data/course.db` |
| `QUIZ_COOLDOWN_SECONDS` | espera tras un intento fallido | `30` |
| `PUBLIC_URL` | dirección pública, p. ej. `https://curso.midominio.com` (sale en el PDF) | la de la petición |
| `PORT`, `HOST` | dónde escucha `npm start` | Astro |

Al publicar: define `PUBLIC_URL` y usa HTTPS. Si hay un proxy delante, el límite de intentos de acceso ve la dirección del
proxy y se comparte entre todos; limita también en el proxy.

No hay recuperación de contraseña ni verificación de correo.

## Dónde va el contenido

| Qué | Dónde |
| --- | --- |
| Temario (títulos y orden) | `src/data/course.js` |
| Lección | `src/content/lecciones/fase-N/leccion-M.astro`, usando `src/components/LessonBody.astro` |
| Evaluaciones | `src/server/bank/fase-N.js` (formato en `odd/bank-guide.md`) |
| Proyectos y glosario | `src/data/` |
| Lecciones con ejemplo ejecutable | `src/data/runnable.js` |
