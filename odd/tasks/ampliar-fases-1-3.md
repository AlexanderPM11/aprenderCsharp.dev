# Ampliar fases 1-3 (contenido más profundo y casos prácticos)

Branch: main (autorizado por el usuario). Runner: `npm test`, `npm run check:links`.

## Specs
- S1: Analizar a fondo las lecciones de las fases 1, 2 y 3 y ampliar su contenido con más información y casos prácticos, para que al terminar cada punto la persona entienda de qué trata y cómo se ejecuta.
- S2: Decisión propia sobre agregar lecciones: NO se agregan lecciones (cambiaría conteos 47, claves de examen, banco y certificados); se profundiza cada lección existente.
- S3: Cada lección ampliada lleva sección `Caso práctico` y `Errores frecuentes`, código verificado con dotnet y salida exacta; bases existentes se actualizan con `CONTENT_PATCHES`.
- S4: Al terminar, subir todos los cambios pendientes y los realizados (commit + push a main).

## Tasks
- T1 fase-1 l1, l4 (S1,S3) — delegated
- T2 fase-2 l2, l3, l4 (S1,S3) — delegated
- T3 fase-3 l1..l4 (S1,S3) — delegated
- T4 patches en content.js, changelog v1.9, ARCHITECTURE, tests (S3) — inline
- T5 verify + commit + push (S4) — inline

## Log
- L1: "Mira, quiero que me analice esos capítulos [fases 1, 2 y 3], específicamente esos capítulos y cada una de las lecciones y me amplíe más el contenido, le ponga más información, más casos prácticos... quizás puede agregar otras lecciones dentro de cada módulo, pero ya es esta decisión tuya... Luego que todo esté listo, sube todos los cambios que están pendientes y los realizados."
- Route: 3 writers in parallel (disjoint files fase-1/2/3.json), each several minutes of work.
