# Guía del banco de evaluaciones (arquitectura actual)

Referencia técnica general: [`docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md).

## Ubicación real

El banco semilla está en **`src/server/seed/fase-1.json` … `fase-8.json`**, dentro de las propiedades `lessons[].quiz`, `lessons[].exercise` y `exam[]`. No existe `src/server/bank/`. En ejecución, las preguntas viven en la tabla `questions` y se editan desde el panel.

Estructura de archivo (ejemplo):

```json
{
  "number": 1,
  "examKey": "inicio",
  "title": "Introducción a la programación y C# desde cero",
  "weeks": "Semanas 1 a 2",
  "icon": "book",
  "description": "...",
  "project": { "...": "proyecto integrador de la fase" },
  "lessons": [
    {
      "number": 1,
      "key": "fase-1/leccion-1",
      "title": "...",
      "short": "...",
      "level": "basico",
      "quiz": [],
      "exercise": {}
    }
  ],
  "exam": []
}
```

Cada lección tiene **6 preguntas de quiz** y **1 ejercicio**. Cada examen de fase tiene **16 preguntas** (fases 4–8) o **18** (fases 1–3). La plataforma sirve 5 de 6 en quiz (aprueba 80%), 10 al azar en examen (aprueba 70%) y 1 ejercicio (100%).

## Tipos de pregunta

Disponibles en `quiz`, `exam` y `exercise` (validados por `validateQuestion` en `src/server/content.js`):

```js
{ type: 'choice', q: '¿...?', code: 'opcional', options: ['', '', '', ''], answer: 2, why: '...' }
{ type: 'case', scenario: 'Situación realista.', q: '¿Qué harías?', code: 'opcional', options: [4], answer: 0, why: '...' }
{ type: 'bug', scenario: 'opcional', q: '¿Qué corrige el error?', code: 'C# roto', options: [4], answer: 0, why: '...' }
{ type: 'analysis', q: '¿Qué imprime o hace?', code: 'C#', options: [4], answer: 1, why: '...' }
{ type: 'multi', q: 'Marca todas las correctas.', options: [4 o 5], answers: [0, 3], why: '...' }
{ type: 'truefalse', q: 'Afirmación.', answer: false, reasons: [3 justificaciones], reason: 1, why: '...' }
{ type: 'output', prompt: '¿Qué escribe?', code: 'C# determinista', answer: 'línea 1\nlínea 2', why: '...' }
{ type: 'order', prompt: 'Ordena...', lines: [4 a 7 líneas en orden correcto], why: '...' }
{ type: 'problem', prompt: 'Problema breve. Escribe solo el número.', answer: '180', code: 'opcional', why: '...' }
{ type: 'code', prompt: 'Escribe una función/clase...', starter: 'opcional', answer: 'solución esperada', alternatives: ['otra aceptada'], why: '...' }
```

- `truefalse` exige veredicto **y** justificación correctos.
- `output`, `problem` y `code` se comparan normalizando texto; `code` admite `alternatives`.
- `order` debe tener un único orden válido.
- Las opciones se barajan en el servidor: nunca referenciar letras ni posiciones.

## Reglas de calidad

- Cada pool de quiz: al menos 2 `case`, 1 `truefalse`, 1 `multi`, y al menos 2 preguntas con código/análisis cuando el tema lo permita.
- Examen: cubre todas las lecciones; al menos 4 `case`, 2 `truefalse`, 2 `multi`; no repetir preguntas de lecciones.
- Distractores plausibles, longitud y tono similares; varía la posición correcta; evita “todas las anteriores”.
- Preguntas de análisis, predicción, depuración, diseño y trade-offs; no de definición trivial.
- Español neutro; `why` explica por qué la correcta lo es y por qué falla la distractor.
- Verifica el código C# ejecutándolo en una carpeta temporal fuera del repo.

## Pruebas

- Estructura del banco semilla: `tests/bank.test.js` (incluye conteos y tipos).
- Validación/calificación: `tests/content-types.test.js`, `tests/service.test.js`, `tests/api.test.js`.
- Web/panel: `tests/content-admin-web.test.js`.
