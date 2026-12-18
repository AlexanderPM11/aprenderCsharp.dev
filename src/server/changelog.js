// Historial público de versiones y cambios de contenido. Se añaden las entradas nuevas al principio.
export const CHANGELOG = [
  {
    version: 'v1.9',
    date: '2026-12-19',
    title: 'Fases 1 a 3 con más profundidad y casos prácticos',
    summary: 'Nueve lecciones de las tres primeras fases se ampliaron con explicaciones paso a paso, ejemplos verificados, casos prácticos y errores frecuentes.',
    changes: [
      { area: 'Fase 1', title: 'Cómo funciona C# y bucles ampliados', description: 'Algoritmos, compilación, SDK/runtime, estructura del proyecto, bucles con trazas y un caso práctico de notas.', href: '/fase-1/leccion-1' },
      { area: 'Fase 2', title: 'Texto, colecciones, LINQ, errores y archivos', description: 'Más ejemplos y casos prácticos de cadenas, listas, diccionarios, LINQ, excepciones, archivos y JSON.', href: '/fase-2/leccion-2' },
      { area: 'Fase 3', title: 'POO y fundamentos .NET', description: 'Clases, encapsulación, herencia, interfaces, composición y genéricos con casos prácticos completos.', href: '/fase-3/leccion-1' },
    ],
  },
  {
    version: 'v1.8',
    date: '2026-12-18',
    title: 'Lección de métodos y parámetros ampliada',
    summary: 'Más profundidad en firmas, sobrecargas, parámetros opcionales, argumentos con nombre y formas de paso de parámetros.',
    changes: [
      {
        area: 'Fase 2 · Lección 1',
        title: 'Métodos y parámetros ampliada',
        description: 'Anatomía de un método, sobrecargas, argumentos con nombre, tabla comparativa de valor/ref/out/in, ejemplos y errores frecuentes.',
        href: '/fase-2/leccion-1',
      },
    ],
  },
  {
    version: 'v1.7',
    date: '2026-12-18',
    title: 'Recarga garantizada del playground',
    summary: 'El playground solicita el worker y el framework con la versión actual para evitar que el navegador use archivos antiguos en caché.',
    changes: [
      {
        area: 'Playground',
        title: 'Recursos versionados contra caché antigua',
        description: 'El worker y el framework se cargan con la versión actual de novedades, de modo que cada actualización del playground llega al instante.',
        href: '/playground',
      },
    ],
  },
  {
    version: 'v1.6',
    date: '2026-12-18',
    title: 'La mejor nota se conserva al repetir intentos',
    summary: 'El progreso, las competencias, la ficha del alumno y las estadísticas toman siempre la calificación más alta de cada persona en cada evaluación.',
    changes: [
      {
        area: 'Estadísticas',
        title: 'Media basada en el mejor intento',
        description: 'Las estadísticas del curso y la exportación de datos promedian la mejor nota por persona y evaluación; los intentos totales siguen contándose en el historial.',
        href: '/progreso',
      },
    ],
  },
  {
    version: 'v1.5',
    date: '2026-12-18',
    title: 'Entrada de consola en el playground',
    summary: 'Los ejemplos que usan Console.ReadLine ya se pueden ejecutar en el navegador indicando la entrada de consola.',
    changes: [
      {
        area: 'Playground',
        title: 'Entrada de consola simulada',
        description: 'El panel TERMINAL incluye un campo opcional de entrada, una línea por cada Console.ReadLine, para que los programas interactivos funcionen en WebAssembly.',
        href: '/playground',
      },
    ],
  },
  {
    version: 'v1.4',
    date: '2026-12-18',
    title: 'Lección 3 ampliada, fechas de lección y novedades',
    summary: 'Más profundidad en operadores y decisiones, fecha de creación y actualización al final de cada lección y un historial público de cambios.',
    changes: [
      {
        area: 'Fase 1 · Lección 3',
        title: 'Operadores y decisiones ampliada',
        description: 'Precedencia, división entera, asignación compuesta, tabla de verdad, cortocircuito, ejemplos con if/else if/else y errores frecuentes.',
        href: '/fase-1/leccion-3',
      },
      {
        area: 'Lecciones',
        title: 'Fecha de creación y última actualización',
        description: 'Cada lección muestra al final la fecha en que se creó y la última vez que se actualizó su contenido.',
      },
      {
        area: 'Novedades',
        title: 'Historial público de versiones',
        description: 'Nueva página con los cambios de contenido publicados y enlaces directos a las lecciones afectadas.',
        href: '/novedades',
      },
    ],
  },
  {
    version: 'v1.3',
    date: '2026-12-18',
    title: 'Lección 2: tipos básicos de C#',
    summary: 'La lección de variables y tipos amplía los tipos primitivos que faltaban y refuerza su pregunta de evaluación.',
    changes: [
      {
        area: 'Fase 1 · Lección 2',
        title: 'Tipos básicos ampliados',
        description: 'Se añaden char, long, short, byte, float, object, variantes enteras con y sin signo y una aclaración sobre var, con tabla comparativa y ejemplos.',
        href: '/fase-1/leccion-2',
      },
    ],
  },
  {
    version: 'v1.2',
    date: '2026-12-17',
    title: 'Experiencia de aprendizaje guiada',
    summary: 'Nuevas herramientas formativas que acompañan el estudio sin cambiar el progreso ni el certificado.',
    changes: [
      {
        area: 'Práctica',
        title: 'Laboratorios, pistas progresivas y retos de C#',
        description: 'Cada lección incluye pasos y pistas que no revelan la solución; la sección de retos añade problemas con pruebas ocultas y explicación.',
        href: '/retos',
      },
      {
        area: 'Aprendizaje',
        title: 'Mapa de competencias y recomendaciones',
        description: 'Resumen de dominio por áreas, puntos débiles y recomendaciones personalizadas según la actividad y los errores frecuentes.',
        href: '/competencias',
      },
      {
        area: 'Repaso',
        title: 'Evaluaciones de recuperación',
        description: 'Práctica de conocimientos de fases anteriores con explicación de cada respuesta y sin alterar el progreso.',
        href: '/repaso',
      },
    ],
  },
  {
    version: 'v1.1',
    date: '2026-12-17',
    title: 'Entrevistas técnicas con IA por fase',
    summary: 'Práctica complementaria y opcional al final de cada fase, con informe autodeclarado y no verificado.',
    changes: [
      {
        area: 'Evaluación',
        title: 'Entrevista técnica con IA',
        description: 'Cada fase tiene una entrevista propia con prompt contextual, rúbrica, historial de intentos, estados y aviso de resultado no verificado.',
        href: '/fase-1/entrevista',
      },
    ],
  },
  {
    version: 'v1.0',
    date: '2026-12-17',
    title: 'Curso ampliado a 8 fases y 47 lecciones',
    summary: 'Nueva estructura del curso con proyectos integradores, contenido ampliado y mejoras del sitio.',
    changes: [
      {
        area: 'Contenido',
        title: 'Ocho fases y proyectos integradores',
        description: 'Se añaden las fases 1 a 3 y se reorganizan las antiguas fases 4 a 8 conservando progreso, intentos y certificados.',
        href: '/proyectos',
      },
      {
        area: 'Sitio',
        title: 'Playground móvil y certificados editables',
        description: 'Mejoras de uso del playground en pantallas pequeñas y edición con vista previa de los certificados desde el panel.',
        href: '/playground',
      },
    ],
  },
];
