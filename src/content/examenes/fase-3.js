export default [
  {
    q: 'Unes Clientes y Pedidos con INNER JOIN. ¿Qué pasa con un cliente que no tiene pedidos?',
    options: [
      'Aparece con NULL en los datos del pedido',
      'No aparece en el resultado',
      'La consulta da un error',
      'Aparece una vez por cada pedido de otros clientes',
    ],
    answer: 1,
    why: 'INNER JOIN solo devuelve filas con pareja en ambas tablas. Para conservar a ese cliente se usa LEFT JOIN.',
  },
  {
    q: '¿Cuál es la diferencia principal entre un índice clustered y uno non-clustered?',
    options: [
      'El clustered solo sirve para textos y el non-clustered para números',
      'El non-clustered solo puede existir una vez por tabla',
      'El clustered es la tabla misma ordenada por la clave; el non-clustered es una estructura aparte',
      'El clustered se borra al reiniciar el servidor',
    ],
    answer: 2,
    why: 'Por eso solo puede haber un índice clustered, mientras que puede haber varios non-clustered.',
  },
  {
    q: 'SQL Server detecta un deadlock entre dos transacciones. ¿Qué hace?',
    options: [
      'Elige una como víctima, deshace sus cambios y le devuelve el error 1205',
      'Espera indefinidamente a que una de las dos termine',
      'Confirma las dos transacciones a la vez',
      'Borra las tablas implicadas',
    ],
    answer: 0,
    why: 'Así la otra puede continuar. La aplicación puede repetir la transacción deshecha.',
  },
  {
    q: '¿Para qué sirve AsNoTracking en EF Core?',
    options: [
      'Para crear una migración sin aplicarla',
      'Para activar la carga perezosa',
      'Para bloquear las filas leídas',
      'Para leer sin que EF Core vigile los cambios de esos objetos',
    ],
    answer: 3,
    why: 'En consultas de solo lectura ahorra memoria y tiempo.',
  },
  {
    q: 'Tu pantalla hace una consulta para listar 50 autores y 50 consultas más para sus libros. ¿Cómo lo corriges?',
    options: [
      'Añadiendo una columna RowVersion',
      'Pidiendo los datos juntos con Include o con una proyección',
      'Activando la carga perezosa',
      'Cambiando el nivel de aislamiento a SERIALIZABLE',
    ],
    answer: 1,
    why: 'Es el problema N+1. Se resuelve pidiendo lo necesario de una vez en lugar de una consulta por autor.',
  },
  {
    q: '¿Qué consigues al añadir RowVersion a una entidad?',
    options: [
      'Que la fila quede bloqueada mientras un usuario la mira',
      'Que se guarde una copia de cada versión anterior',
      'Detectar al guardar que otra persona cambió la fila',
      'Que las consultas usen siempre un índice',
    ],
    answer: 2,
    why: 'Es concurrencia optimista: no bloquea, pero rechaza la actualización si la versión ya no coincide.',
  },
  {
    q: '¿En qué caso es más razonable elegir Dapper en lugar de EF Core?',
    options: [
      'Cuando no quieres escribir nada de SQL',
      'Cuando necesitas migraciones automáticas',
      'Cuando una consulta medida como crítica requiere controlar el SQL exacto',
      'Cuando quieres que se detecten solos los cambios de los objetos',
    ],
    answer: 2,
    why: 'Con Dapper tú escribes el SQL. Las otras necesidades son puntos fuertes de EF Core.',
  },
  {
    q: 'Una tabla de líneas de pedido tiene como clave (Pedido, Producto) y guarda el nombre del producto. ¿Qué forma normal incumple?',
    options: [
      'La segunda, porque el nombre depende solo de una parte de la clave',
      'La primera, porque tiene dos columnas en la clave',
      'Ninguna, porque los nombres se pueden repetir libremente',
      'Solo la tercera, porque toda clave compuesta está prohibida',
    ],
    answer: 0,
    why: 'El nombre depende del producto, no del par pedido y producto. Debe ir en la tabla Productos.',
  },
  {
    q: 'En el patrón cache-aside, cambia un precio. ¿Qué conviene hacer?',
    options: [
      'Borrar la base de datos y dejar la caché',
      'Guardar el precio en la base de datos y después borrar la clave de la caché',
      'Borrar la clave y no guardar el precio en ningún sitio',
      'Quitar la caducidad para que la copia dure más',
    ],
    answer: 1,
    why: 'La siguiente lectura no encontrará la copia y traerá el precio nuevo de la base de datos.',
  },
  {
    q: '¿Qué situación encaja mejor con una base de datos de documentos?',
    options: [
      'Contabilidad con muchas reglas entre tablas',
      'Reportes que cruzan datos de formas imposibles de prever',
      'Un sistema donde cada dato debe guardarse en una sola tabla normalizada',
      'Un catálogo donde cada producto tiene atributos distintos y se lee completo',
    ],
    answer: 3,
    why: 'Cada documento puede tener sus propios atributos y se obtiene entero sin unir tablas.',
  },
];
