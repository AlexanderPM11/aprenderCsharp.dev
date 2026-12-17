export default [
  {
    q: '¿Qué prueba una prueba unitaria?',
    options: ['El programa completo desde el navegador', 'Una sola pieza, como un método, sin base de datos ni internet', 'La velocidad del servidor', 'La configuración de la nube'],
    answer: 1,
    why: 'Las pruebas unitarias aíslan una pieza. Por eso son rápidas y señalan con precisión dónde está el fallo.',
  },
  {
    q: 'En xUnit, ¿qué marca usas para ejecutar la misma prueba con varios datos distintos?',
    options: ['[Fact]', '[Benchmark]', '[Theory] con [InlineData]', '[Params]'],
    answer: 2,
    why: '[Theory] repite la prueba una vez por cada [InlineData]. [Fact] la ejecuta una sola vez.',
  },
  {
    q: 'Quieres probar tu API completa en memoria, sin publicarla. ¿Qué usas?',
    options: ['WebApplicationFactory', 'BenchmarkDotNet', 'Docker Compose con un volumen', 'git rebase'],
    answer: 0,
    why: 'WebApplicationFactory enciende la API dentro de la prueba y te da un cliente para llamarla.',
  },
  {
    q: '¿Qué consigue un multi-stage build?',
    options: ['Encender varios servicios a la vez', 'Ejecutar las pruebas en la nube', 'Guardar los datos al borrar un contenedor', 'Una imagen final sin el SDK ni el código fuente, más pequeña'],
    answer: 3,
    why: 'Se compila en una etapa y a la imagen final solo se copia el programa publicado.',
  },
  {
    q: 'En compose, ¿para qué sirve un volumen en la base de datos?',
    options: ['Para que la base vaya más rápido', 'Para que los datos sigan ahí aunque se borre el contenedor', 'Para abrir un puerto en tu PC', 'Para guardar la imagen de la API'],
    answer: 1,
    why: 'El volumen vive fuera del contenedor. Solo se pierde si lo borras a propósito.',
  },
  {
    q: 'En un flujo de CI, ¿qué debe pasar si las pruebas fallan?',
    options: ['Publicar y avisar después', 'Saltarse las pruebas la próxima vez', 'Detener el flujo y no publicar', 'Borrar la rama principal'],
    answer: 2,
    why: 'El objetivo de la integración continua es que un cambio roto no llegue a los usuarios.',
  },
  {
    q: '¿Qué servicio de Azure guarda contraseñas y claves?',
    options: ['Key Vault', 'Blob Storage', 'App Service', 'Application Insights'],
    answer: 0,
    why: 'Key Vault es el almacén de secretos. La aplicación los lee con su identidad.',
  },
  {
    q: '¿Para qué sirve la identidad administrada de un App Service?',
    options: ['Para que los usuarios se registren', 'Para comprimir las respuestas', 'Para cambiar el nombre del dominio', 'Para que la aplicación use otros servicios de Azure sin guardar contraseñas'],
    answer: 3,
    why: 'Azure da una identidad a la aplicación y tú le asignas solo los permisos necesarios.',
  },
  {
    q: 'Antes de optimizar un código que parece lento, ¿qué conviene hacer?',
    options: ['Reescribirlo en otro lenguaje', 'Medir en modo Release y encontrar dónde se gasta el tiempo', 'Activar la compresión en todo', 'Medir una vez en modo Debug'],
    answer: 1,
    why: 'Sin mediciones puedes optimizar la parte equivocada. BenchmarkDotNet y el profiling dan datos fiables.',
  },
  {
    q: '¿Cuándo es arriesgado hacer rebase?',
    options: ['En una rama que solo usas tú', 'Antes de abrir un pull request desde tu rama', 'En una rama que otras personas también usan', 'Cuando el proyecto tiene pruebas'],
    answer: 2,
    why: 'Rebase reescribe los commits. Quien ya los tenía queda con una historia distinta.',
  },
];
