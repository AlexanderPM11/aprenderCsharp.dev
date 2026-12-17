export default {
  lessons: {
    // 1. SQL Server: joins, índices, planes, procedimientos, aislamiento, deadlocks
    1: {
      questions: [
        {
          type: 'choice',
          q: 'Ana tiene dos pedidos (50 y 8). Luis no tiene ninguno. ¿Qué filas devuelve esta consulta?',
          code: `SELECT c.Nombre, p.Total
FROM Clientes AS c
LEFT JOIN Pedidos AS p ON p.ClienteId = c.Id
WHERE p.Total > 10;`,
          options: [
            'Ana con 50, y Luis con NULL',
            'Ana con 50, Ana con 8 y Luis con NULL',
            'Solo la fila de Ana con 50',
            'Ana con 50, Ana con NULL y Luis con NULL',
          ],
          answer: 2,
          why: 'El LEFT JOIN primero conserva a Luis con NULL, pero después WHERE filtra las filas. NULL significa "no hay dato" y no cumple "mayor que 10", así que Luis desaparece. LEFT JOIN no protege las filas frente a un WHERE sobre la tabla derecha.',
        },
        {
          type: 'case',
          scenario: 'Una tabla Pedidos tiene millones de filas y su clave primaria es Id. La pantalla más usada busca los pedidos de un cliente y muestra solo Fecha y Total. El plan de ejecución muestra un Index Scan de toda la tabla clustered.',
          q: '¿Qué harías?',
          options: [
            'Crear un índice non-clustered por ClienteId que incluya Fecha y Total',
            'Crear un segundo índice clustered por ClienteId sin tocar la clave primaria',
            'Crear un índice non-clustered en cada columna de la tabla por separado',
            'Subir el aislamiento a SERIALIZABLE para que la lectura vaya directa',
          ],
          answer: 0,
          why: 'El índice por ClienteId permite ir directo a las filas (Seek) y, al incluir Fecha y Total, cubre la consulta sin volver a la tabla. No puede haber dos índices clustered. Un índice por columna encarece las escrituras y el aislamiento no tiene relación con la forma de buscar.',
        },
        {
          type: 'case',
          scenario: 'Dos procesos fallan a veces con el error 1205. Uno actualiza primero Cuentas y luego Movimientos. El otro actualiza primero Movimientos y luego Cuentas, dentro de la misma clase de transacción.',
          q: '¿Qué cambio ataca la causa?',
          options: [
            'Alargar ambas transacciones para que una termine antes de que empiece la otra',
            'Pasar ambos procesos a SERIALIZABLE para que no puedan cruzarse',
            'Quitar las transacciones para que no se retengan bloqueos entre los dos cambios',
            'Hacer que ambos modifiquen las tablas en el mismo orden y repetir ante un 1205',
          ],
          answer: 3,
          why: 'El cruce nace del orden opuesto: cada uno retiene lo que el otro necesita. Con el mismo orden, uno simplemente espera. SERIALIZABLE retiene más bloqueos, alargar agrava el problema y quitar la transacción permite cambios a medias.',
        },
        {
          type: 'truefalse',
          q: 'Si una consulta muestra un Table Scan, siempre hay que crear un índice para eliminarlo.',
          answer: false,
          reasons: [
            'Un Table Scan solo aparece cuando la tabla ya tiene un índice clustered',
            'Recorrer todo puede ser razonable si la tabla es pequeña o se piden casi todas las filas',
            'Los índices aceleran por igual lecturas y escrituras, así que da lo mismo crearlo',
          ],
          reason: 1,
          why: 'Lo que importa es cuánto trabajo cuesta. Si se necesita casi todo, leer todo es adecuado. Además, cada índice encarece INSERT, UPDATE y DELETE. Una tabla con índice clustered muestra Clustered Index Scan, no Table Scan.',
        },
        {
          type: 'multi',
          q: 'Una transacción usa READ COMMITTED, sin READ_COMMITTED_SNAPSHOT. Marca todo lo que aún puede ocurrirle.',
          options: [
            'Leer un cambio de otra transacción que no se ha confirmado',
            'Leer una fila dos veces y obtener valores distintos',
            'Repetir una búsqueda y encontrar filas nuevas',
            'Verse elegida como víctima de un deadlock',
          ],
          answers: [1, 2, 3],
          why: 'READ COMMITTED evita la lectura sucia, pero no la lectura no repetible ni las filas fantasma. Tampoco impide los deadlocks, que dependen de cómo se cruzan los bloqueos.',
        },
        {
          type: 'choice',
          q: 'Las dos cuentas existen. El segundo UPDATE provoca un error porque incumple una regla de la tabla. ¿Cómo quedan los saldos?',
          code: `SET XACT_ABORT ON;
BEGIN TRANSACTION;
    UPDATE Cuentas SET Saldo = Saldo - 100 WHERE Id = 1;
    UPDATE Cuentas SET Saldo = Saldo + 100 WHERE Id = 2; -- error
COMMIT TRANSACTION;`,
          options: [
            'La cuenta 1 pierde 100 y la cuenta 2 no cambia',
            'Las dos cambian, porque COMMIT aparece al final',
            'Ninguna cambia: se deshace toda la transacción',
            'La cuenta 1 queda bloqueada hasta reiniciar el servidor',
          ],
          answer: 2,
          why: 'Con XACT_ABORT ON, un error en ejecución detiene el lote y deshace la transacción completa. El COMMIT no llega a ejecutarse. Sin esa protección, según el error, podría confirmarse solo el primer cambio.',
        },
      ],
      exercise: {
        type: 'order',
        prompt: 'Ordena las líneas para obtener, por cada cliente activo, cuántos pedidos tiene (también si tiene cero), ordenado de más a menos.',
        lines: [
          'SELECT c.Nombre, COUNT(p.Id) AS Pedidos',
          'FROM Clientes AS c',
          'LEFT JOIN Pedidos AS p ON p.ClienteId = c.Id',
          'WHERE c.Activo = 1',
          'GROUP BY c.Id, c.Nombre',
          'ORDER BY Pedidos DESC;',
        ],
        why: 'En T-SQL se escribe SELECT, FROM, los joins, WHERE, GROUP BY y ORDER BY. WHERE filtra filas antes de agrupar y ORDER BY ordena el resultado final.',
      },
    },

    // 2. EF Core: tracking, migraciones, carga, N+1, RowVersion
    2: {
      questions: [
        {
          type: 'choice',
          q: 'El producto vale Stock = 10 en la base. ¿Qué queda guardado al final?',
          code: `var p = db.Productos.AsNoTracking().First();
p.Stock = 3;
db.SaveChanges();`,
          options: [
            'Stock = 3, porque SaveChanges guarda todo objeto leído',
            'Stock = 3, pero solo después de aplicar una migración',
            'Se lanza una excepción de concurrencia porque el objeto no tiene tracking',
            'Stock = 10, porque EF Core no está vigilando ese objeto',
          ],
          answer: 3,
          why: 'AsNoTracking entrega un objeto que el contexto no sigue. SaveChanges no encuentra cambios y no envía ningún UPDATE, sin error. Las migraciones cambian la estructura de las tablas, no sus datos al guardar.',
        },
        {
          type: 'case',
          scenario: 'Una API lista 200 autores con la cantidad de libros de cada uno. Los registros muestran 201 consultas por petición. La pantalla no modifica nada y no muestra ningún otro dato de los libros.',
          q: '¿Qué harías?',
          options: [
            'Proyectar con Select el nombre y el conteo de libros en una sola consulta',
            'Activar la carga perezosa para que los libros se traigan cuando hagan falta',
            'Añadir RowVersion a Autor y Libro para evitar lecturas repetidas',
            'Mantener el bucle y añadir AsNoTracking a la consulta de autores',
          ],
          answer: 0,
          why: 'La proyección pide justo lo que se muestra y evita una consulta por autor. La carga perezosa es precisamente lo que suele producir N+1. AsNoTracking ahorra memoria, pero no reduce la cantidad de consultas.',
        },
        {
          type: 'case',
          scenario: 'En tu clase Cliente renombraste la propiedad Telefono a Celular. La tabla en producción tiene miles de teléfonos guardados y ya generaste una migración nueva.',
          q: '¿Qué haces antes de aplicarla?',
          options: [
            'La aplico directamente, porque las migraciones nunca pierden datos',
            'La sustituyo por EnsureCreated, que actualiza las tablas existentes',
            'Reviso su contenido y confirmo que renombra la columna sin borrarla',
            'Borro las migraciones anteriores para que la nueva parta de cero',
          ],
          answer: 2,
          why: 'Una migración es código que puedes y debes revisar: renombrar o quitar columnas puede destruir datos. EnsureCreated no actualiza una base que ya tiene tablas, y borrar el historial desajusta las migraciones con la base.',
        },
        {
          type: 'truefalse',
          q: 'En una aplicación web basta con añadir [Timestamp] para detectar que otro usuario guardó mientras alguien tenía el formulario abierto, aunque al guardar simplemente vuelvas a leer la fila y la modifiques.',
          answer: false,
          reasons: [
            'RowVersion solo detecta cambios hechos por el mismo DbContext',
            'Hay que devolver la versión que vio el usuario y ponerla como valor original',
            'RowVersion bloquea la fila al leerla, así que el segundo usuario ni siquiera puede abrirla',
          ],
          reason: 1,
          why: 'Si vuelves a leer al guardar, obtienes la versión nueva y la comprobación pasa: pisas el cambio ajeno. Hay que enviar la versión al navegador y asignarla a OriginalValue. La concurrencia optimista no bloquea filas.',
        },
        {
          type: 'multi',
          q: 'Marca las afirmaciones correctas sobre este código.',
          code: `var cliente = db.Clientes.Include(c => c.Pedidos).First();
cliente.Pedidos[0].Total += 5;
db.SaveChanges();`,
          options: [
            'Include trae los pedidos junto con el cliente',
            'El cambio en el total se guarda porque el pedido está vigilado',
            'Necesita los proxies de carga perezosa para leer Pedidos',
            'Si el cliente no tuviera pedidos, el índice 0 fallaría',
          ],
          answers: [0, 1, 3],
          why: 'Include es carga anticipada y los objetos quedan con tracking, así que SaveChanges detecta el cambio. No hacen falta proxies: los datos ya están cargados. Include no inventa pedidos: con la lista vacía, el índice 0 no existe.',
        },
        {
          type: 'choice',
          q: 'El mismo contexto ya leyó el producto con Stock = 10. Otro contexto lo cambia a 8. ¿Qué muestra la última línea?',
          code: `var a = db.Productos.First(p => p.Id == 1); // Stock 10
// otro contexto guarda Stock = 8
var b = db.Productos.First(p => p.Id == 1);
Console.WriteLine(b.Stock);`,
          options: ['8', '10', '18', 'Lanza DbUpdateConcurrencyException'],
          answer: 1,
          why: 'La consulta va a la base, pero con tracking el contexto ya conoce esa entidad y devuelve el mismo objeto, con sus valores en memoria. La excepción de concurrencia solo puede ocurrir al guardar.',
        },
      ],
      exercise: {
        type: 'order',
        prompt: 'Ordena los pasos en los que dos personas chocan al editar un producto protegido con RowVersion.',
        lines: [
          'La aplicación lee el producto junto con su versión',
          'La aplicación envía el producto y la versión al navegador de Ana',
          'Mientras Ana edita, Luis guarda un cambio y la versión de la fila cambia',
          'Ana envía el formulario con la versión que había recibido',
          'La aplicación asigna esa versión como valor original',
          'SaveChanges intenta el UPDATE y no coincide ninguna fila',
          'EF Core lanza DbUpdateConcurrencyException',
        ],
        why: 'La protección depende de conservar la versión que Ana vio y compararla al actualizar. Como Luis la cambió, el UPDATE de Ana afecta cero filas y EF Core avisa en lugar de pisar el dato.',
      },
    },

    // 3. Dapper y cuándo preferirlo a EF
    3: {
      questions: [
        {
          type: 'choice',
          q: 'La tabla tiene una columna llamada nombre_completo. ¿Qué cambio hace que Dapper llene bien la propiedad Nombre?',
          code: `record Cliente(int Id, string Nombre);
var lista = await conexion.QueryAsync<Cliente>(
    "SELECT Id, nombre_completo FROM Clientes");`,
          options: [
            'Escribir nombre_completo AS Nombre en el SELECT',
            'Ejecutar una migración desde Dapper antes de consultar',
            'Pasar @Nombre como parámetro de la consulta',
            'Cambiar QueryAsync por ExecuteAsync',
          ],
          answer: 0,
          why: 'Dapper empareja por nombre, y un alias hace que la columna llegue como Nombre. Dapper no tiene migraciones. Los parámetros envían valores, no renombran columnas, y ExecuteAsync no devuelve filas.',
        },
        {
          type: 'case',
          scenario: 'Una pantalla permite ordenar productos por la columna que elija el usuario. Un compañero pasa el nombre elegido como @columna en ORDER BY y la ordenación no funciona como esperaba.',
          q: '¿Cómo lo resuelves de forma segura?',
          options: [
            'Concatenar el texto del usuario en el SQL, porque ORDER BY solo ordena y no modifica datos',
            'Buscar la elección en una lista fija de columnas y usar solo ese nombre permitido',
            'Encerrar el parámetro entre comillas dentro del ORDER BY',
            'Guardar el texto del usuario en un stored procedure y concatenarlo allí',
          ],
          answer: 1,
          why: 'Un parámetro representa un valor, no un nombre de columna. La lista fija garantiza que solo entra en el SQL un texto escrito por ti. Concatenar lo del usuario abre la inyección, también dentro de un procedimiento.',
        },
        {
          type: 'case',
          scenario: 'Tu aplicación usa EF Core. Un reporte mensual tarda mucho: lo mediste, ya usa AsNoTracking y solo pide las columnas necesarias. El equipo quiere un SQL con una forma que EF Core no genera.',
          q: '¿Qué decisión es la más razonable?',
          options: [
            'Reescribir toda la aplicación con Dapper para que sea coherente',
            'Activar la carga perezosa para que el reporte pida menos datos al principio',
            'Escribir ese reporte con Dapper y dejar el resto en EF Core',
            'Mantener EF Core y añadir RowVersion a las tablas del reporte',
          ],
          answer: 2,
          why: 'Se pueden combinar: Dapper solo donde hay un motivo medido. Reescribir todo cuesta mucho y pierde seguimiento de cambios y migraciones. La carga perezosa multiplica consultas y RowVersion sirve para detectar choques al guardar.',
        },
        {
          type: 'truefalse',
          q: 'Si una consulta es lenta porque a la tabla le falta un índice, cambiar de EF Core a Dapper la arregla.',
          answer: false,
          reasons: [
            'Dapper no puede ejecutar consultas sobre tablas que tengan índices',
            'El trabajo lento lo hace SQL Server, sea cual sea la librería que envía el SQL',
            'Dapper crea los índices que faltan cuando detecta una consulta lenta',
          ],
          reason: 1,
          why: 'Dapper reduce el trabajo extra del lado de .NET, pero SQL Server seguirá recorriendo la tabla. Primero mira el plan de ejecución y el índice. Dapper ni crea índices ni tiene problema con ellos.',
        },
        {
          type: 'multi',
          q: 'Un usuario escribe el valor de nombre. Marca las llamadas protegidas contra inyección SQL.',
          options: [
            'QueryAsync<U>("SELECT * FROM U WHERE Nombre = @nombre", new { nombre })',
            'QueryAsync<U>($"SELECT * FROM U WHERE Nombre = \'{nombre}\'")',
            'ExecuteAsync("UPDATE U SET Nombre = @nombre WHERE Id = @id", new { nombre, id })',
            'QueryAsync<U>("SELECT * FROM U WHERE Nombre = \'" + nombre + "\'")',
          ],
          answers: [0, 2],
          why: 'Con @nombre el valor viaja separado del texto SQL. La interpolación de C# y la suma de textos pegan el valor antes de que Dapper reciba nada, aunque el código parezca más limpio.',
        },
        {
          type: 'choice',
          q: 'Hay dos usuarios llamados Ana. ¿Qué ocurre?',
          code: `var u = await conexion.QuerySingleOrDefaultAsync<Usuario>(
    "SELECT Id, Nombre FROM Usuarios WHERE Nombre = @nombre",
    new { nombre = "Ana" });`,
          options: [
            'Devuelve la primera Ana que encuentre',
            'Devuelve null porque la búsqueda es ambigua',
            'Devuelve una lista con las dos filas',
            'Lanza una excepción porque hay más de una fila',
          ],
          answer: 3,
          why: 'Single exige como máximo un resultado; OrDefault solo cubre el caso de cero filas. Si esperas varias, usa QueryAsync. Si el nombre debe ser único, la base de datos debe garantizarlo.',
        },
      ],
      exercise: {
        type: 'output',
        prompt: '¿Qué escribe este programa? Escribe la salida exacta. Fíjate en cómo queda el texto SQL.',
        code: `var nombre = "x' OR '1'='1";
var pegado = "WHERE Nombre = '" + nombre + "'";
var seguro = "WHERE Nombre = @nombre";

Console.WriteLine(pegado);
Console.WriteLine(seguro);
Console.WriteLine(pegado.Contains(" OR "));
Console.WriteLine(seguro.Contains(nombre));`,
        answer: `WHERE Nombre = 'x' OR '1'='1'
WHERE Nombre = @nombre
True
False`,
        why: 'Al concatenar, las comillas del usuario cierran el texto y OR pasa a formar parte de la orden. Con el parámetro, el texto SQL no cambia nunca y el valor se envía aparte.',
      },
    },

    // 4. Normalización y desnormalización
    4: {
      questions: [
        {
          type: 'choice',
          q: '¿Qué problema de diseño tiene esta tabla?',
          code: `CREATE TABLE Matriculas (
    AlumnoId int,
    CursoId int,
    NombreCurso nvarchar(50),
    Nota int,
    PRIMARY KEY (AlumnoId, CursoId));`,
          options: [
            'Incumple la 1FN porque la clave tiene dos columnas',
            'Incumple la 2FN porque NombreCurso depende solo de CursoId',
            'Incumple la 3FN porque Nota depende del alumno y del curso',
            'Ninguno: cada columna tiene un solo valor, y eso basta',
          ],
          answer: 1,
          why: 'NombreCurso depende de una parte de la clave compuesta. Debe ir en una tabla Cursos. Nota sí depende de toda la clave. Tener un valor por celda solo asegura la 1FN.',
        },
        {
          type: 'case',
          scenario: 'La tabla Empleados tiene EmpleadoId, DepartamentoId y TelefonoDepartamento. Al cambiar el teléfono de un departamento, algunas filas quedaron con el número antiguo.',
          q: '¿Qué harías?',
          options: [
            'Crear un índice por DepartamentoId para que las copias coincidan',
            'Añadir una columna TelefonoAnterior a cada empleado',
            'Mover el teléfono a una tabla Departamentos y referenciarla',
            'Unir departamento y teléfono en una sola columna de texto',
          ],
          answer: 2,
          why: 'El teléfono depende del departamento, no del empleado: es una dependencia transitiva (3FN). Guardado una vez no puede contradecirse. Un índice acelera búsquedas, pero no mantiene iguales las copias.',
        },
        {
          type: 'case',
          scenario: 'Una tienda calcula las facturas antiguas con el precio actual de la tabla Productos. Al subir un precio, cambian los importes de ventas ya cerradas.',
          q: '¿Qué diseño lo corrige?',
          options: [
            'Guardar en cada línea el precio al que se vendió el producto',
            'Seguir leyendo de Productos, porque copiar el precio rompe la normalización',
            'Impedir que se modifiquen los precios una vez creado el producto',
            'Guardar el precio actual en la tabla Clientes para cada comprador',
          ],
          answer: 0,
          why: 'El precio de venta es un hecho distinto del precio actual y pertenece a la línea del pedido. No es una copia redundante. Prohibir subir precios no sirve al negocio, y el cliente no determina el precio histórico.',
        },
        {
          type: 'truefalse',
          q: 'Para que una lectura sea rápida conviene desnormalizar desde el primer diseño.',
          answer: false,
          reasons: [
            'SQL Server no permite guardar un mismo dato en dos tablas',
            'Cada copia obliga a mantenerla, así que conviene medir y probar índices antes',
            'Las consultas con joins son siempre más rápidas que las de una sola tabla',
          ],
          reason: 1,
          why: 'Desnormalizar cambia escrituras más complejas y riesgo de contradicciones por lecturas más simples. Se hace ante una necesidad medida. SQL Server permite repetir datos y los joins no son gratis.',
        },
        {
          type: 'multi',
          q: 'Guardas CantidadArticulos en Pedidos para no sumar las líneas cada vez. Marca las decisiones que mantienen el diseño bajo control.',
          options: [
            'Actualizar el total en la misma transacción que cambia las líneas',
            'Considerar las líneas como el dato original y el total como copia',
            'Actualizar el total solo cuando un usuario note que está mal',
            'Contemplar también borrados y cambios de cantidad, no solo altas',
          ],
          answers: [0, 1, 3],
          why: 'Una copia necesita un origen claro y actualizarse en todos los caminos que lo cambian, idealmente de forma atómica. Esperar a que alguien lo note deja datos falsos en producción.',
        },
        {
          type: 'choice',
          q: 'Con este diseño, ¿qué no puede registrarse sin inventar datos?',
          code: `CREATE TABLE Ventas (
    PedidoId int NOT NULL,
    ProductoId int NOT NULL,
    NombreProducto nvarchar(50) NOT NULL,
    Cantidad int NOT NULL,
    PRIMARY KEY (PedidoId, ProductoId));`,
          options: [
            'Dos productos distintos dentro de un mismo pedido',
            'Un mismo producto vendido en dos pedidos distintos',
            'Un producto nuevo que todavía no se ha vendido',
            'Una venta con una cantidad mayor que uno',
          ],
          answer: 2,
          why: 'El producto solo existe como parte de una venta, porque PedidoId es obligatorio. Es una anomalía de inserción. Una tabla Productos separada la elimina; las otras situaciones ya caben en esta tabla.',
        },
      ],
      exercise: {
        type: 'order',
        prompt: 'Partes de una tabla con pedidos cuya columna Productos contiene listas. Ordena los pasos para normalizarla.',
        lines: [
          'Separar la lista para tener una fila por cada producto de cada pedido',
          'Fijar la clave compuesta (Pedido, Producto) de esas filas',
          'Mover a Pedidos lo que depende solo del número de pedido: cliente y ciudad',
          'Mover a Clientes la ciudad, que depende del cliente y no directamente del pedido',
        ],
        why: 'Primero un valor por celda (1FN). Con la clave ya definida se detectan las dependencias de solo una parte (2FN). Al final se quitan las dependencias a través de otra columna (3FN).',
      },
    },

    // 5. Caché: IMemoryCache, Redis, cache-aside, invalidación
    5: {
      questions: [
        {
          type: 'choice',
          q: '¿Qué error tiene este código?',
          code: `var clave = "pedidos-recientes";
if (!cache.TryGetValue(clave, out List<Pedido>? lista))
{
    lista = ObtenerPedidos(usuarioId);
    cache.Set(clave, lista, TimeSpan.FromMinutes(5));
}
return lista;`,
          options: [
            'La clave no distingue usuarios: uno puede recibir pedidos de otro',
            'Cache-aside exige guardar una copia en la caché antes de leer la base de datos',
            'IMemoryCache no admite listas, solo textos y números',
            'La caducidad hace que la clave se comparta entre servidores',
          ],
          answer: 0,
          why: 'Todo lo que cambia el resultado debe formar parte de la clave, por ejemplo pedidos-recientes:{usuarioId}. El orden leer-fuente y luego guardar es el correcto, IMemoryCache admite objetos y nada aquí se comparte entre servidores.',
        },
        {
          type: 'case',
          scenario: 'Tu API corre en tres servidores con IMemoryCache. Tras cambiar un precio borras la clave en el servidor que recibió el cambio. Los clientes ven precios distintos según qué servidor los atiende.',
          q: '¿Qué harías?',
          options: [
            'Usar caducidad deslizante para que las copias de los tres servidores se sincronicen',
            'Compartir la caché con Redis para que todos consulten la misma copia',
            'Crear tres claves distintas dentro de cada servidor',
            'Borrar la clave dos veces en el servidor que recibió el cambio',
          ],
          answer: 1,
          why: 'Cada IMemoryCache es independiente y el borrado solo afecta a uno. Redis da una copia común que se invalida para todos. La caducidad no sincroniza, y repetir el borrado local no llega a los otros servidores.',
        },
        {
          type: 'case',
          scenario: 'El Redis que usas como caché deja de responder. La base de datos sigue funcionando, pero las páginas de productos devuelven error.',
          q: '¿Qué comportamiento deberías programar?',
          options: [
            'Capturar el fallo de Redis y leer de la base, aceptando más lentitud',
            'Devolver las páginas con precios en cero hasta que Redis vuelva a estar disponible',
            'Reintentar sin límite hasta que Redis conteste antes de responder',
            'Guardar los datos solo en Redis para evitar dos fuentes',
          ],
          answer: 0,
          why: 'La caché es una ayuda, no la fuente original: sin ella la aplicación debe seguir, más lenta. Inventar valores es peor que fallar, reintentar sin límite cuelga las peticiones y usar Redis como único origen aumenta la dependencia.',
        },
        {
          type: 'truefalse',
          q: 'Si borras la clave justo después de cada escritura, ya no hace falta ninguna caducidad.',
          answer: false,
          reasons: [
            'La caducidad es necesaria para que la base acepte la escritura',
            'Un borrado puede fallar u olvidarse, o una lectura simultánea puede reponer el valor viejo',
            'Sin caducidad, la caché elimina la clave inmediatamente después de guardarla',
          ],
          reason: 1,
          why: 'La caducidad es la red de seguridad que limita cuánto puede durar un dato viejo. No interviene en la escritura en la base, y una entrada sin plazo no desaparece enseguida por sí sola.',
        },
        {
          type: 'multi',
          q: 'Una clave muy consultada caduca cada minuto y la base sufre picos. Marca las medidas que atacan el problema.',
          options: [
            'Dejar que solo una petición recargue el dato y que las demás esperen',
            'Reducir la caducidad a un segundo para repartir mejor las cargas',
            'Borrar la clave en cada lectura para que siempre esté fresca',
            'Recargar esa clave antes de que caduque, desde un solo proceso',
          ],
          answers: [0, 3],
          why: 'Es una estampida: conviene que solo alguien recargue, ya sea al fallar o antes de caducar. Acortar el plazo multiplica las recargas y borrar al leer elimina el beneficio de la caché.',
        },
        {
          type: 'choice',
          q: 'El producto se consulta cada pocos segundos y otro sistema cambia su precio directamente en la base. ¿Cuándo se verá el precio nuevo?',
          code: `var opciones = new MemoryCacheEntryOptions
{
    SlidingExpiration = TimeSpan.FromMinutes(5)
};
cache.Set("precio:1", precio, opciones);`,
          options: [
            'A los cinco minutos exactos de haberlo guardado',
            'En la siguiente lectura, porque la base avisa a la caché',
            'Quizá nunca mientras sigan las lecturas, porque cada uso renueva el plazo',
            'A los diez minutos, sumando el plazo y la primera lectura',
          ],
          answer: 2,
          why: 'La caducidad deslizante cuenta desde el último uso. Con lecturas continuas la entrada sigue viva. Combínala con una caducidad absoluta o invalida la clave; la base no avisa sola a la caché.',
        },
      ],
      exercise: {
        type: 'output',
        prompt: '¿Qué escribe este programa? Escribe la salida exacta.',
        code: `var baseDatos = new Dictionary<string, int> { ["a"] = 1, ["b"] = 2 };
var cache = new Dictionary<string, int>();

int Leer(string clave)
{
    if (cache.TryGetValue(clave, out var copia)) return copia;
    return cache[clave] = baseDatos[clave];
}

Console.WriteLine(Leer("a"));
baseDatos["a"] = 10;
baseDatos["b"] = 20;
Console.WriteLine(Leer("a") + Leer("b"));
cache.Remove("a");
baseDatos["b"] = 30;
Console.WriteLine(Leer("a") + Leer("b"));`,
        answer: '1\n21\n30',
        why: 'La primera lectura copia a=1. Después, a sigue vieja (1) y b se carga por primera vez con 20: suma 21. Al borrar solo a, se relee 10, pero b conserva la copia de 20: suma 30.',
      },
    },

    // 6. NoSQL: MongoDB, Cosmos DB y cuándo elegirlo
    6: {
      questions: [
        {
          type: 'choice',
          q: 'Cada publicación puede recibir millones de comentarios, que se muestran de 20 en 20. ¿Qué modelo de documentos conviene?',
          options: [
            'Incrustar todos los comentarios en el documento de la publicación',
            'Guardar cada comentario aparte con el id de su publicación',
            'Incrustar la publicación completa y todos sus comentarios en cada autor',
            'Juntar todos los comentarios del sistema en un único documento',
          ],
          answer: 1,
          why: 'Una lista que crece sin límite no debe ir incrustada: el documento crecería sin parar y se leería mucho más de lo necesario. Con referencia puedes pedir solo una página de comentarios.',
        },
        {
          type: 'case',
          scenario: 'En Cosmos DB guardas pedidos y casi todas las consultas piden los pedidos de un cliente. Hay muchos clientes con actividad parecida. Debes elegir la clave de partición.',
          q: '¿Cuál eliges?',
          options: [
            'El país, porque agrupa muchos pedidos en pocos grupos',
            'El estado del pedido, porque tiene valores conocidos y estables',
            'El identificador del cliente, presente en las consultas',
            'Un valor fijo igual para todos, para consultar un solo grupo',
          ],
          answer: 2,
          why: 'Tiene muchos valores distintos, reparte bien y permite ir a un solo grupo en la consulta habitual. País y estado tienen pocos valores y concentran datos; un valor fijo mete todo en una única partición.',
        },
        {
          type: 'case',
          scenario: 'Un equipo pequeño crea un sistema de contabilidad. Cada operación toca varias cuentas y los auditores piden reportes que aún no se conocen. Alguien propone NoSQL "porque escala".',
          q: '¿Qué recomiendas?',
          options: [
            'Una base relacional, por sus reglas, transacciones y consultas variadas',
            'Cosmos DB, porque sus transacciones pueden abarcar documentos de cualquier partición',
            'MongoDB sin esquema, para no tener que pensar en las relaciones',
            'Redis como almacén principal, porque responde más rápido',
          ],
          answer: 0,
          why: 'El problema pide integridad entre registros y reportes no previstos. Las transacciones de Cosmos DB se limitan a una partición, la falta de esquema no elimina las relaciones y la velocidad de una caché no responde a estos requisitos.',
        },
        {
          type: 'truefalse',
          q: 'Como MongoDB permite documentos con campos distintos, la aplicación no necesita validar ni planificar cambios de forma.',
          answer: false,
          reasons: [
            'MongoDB rechaza cualquier documento con campos distintos a los del primero',
            'El código que lee sigue esperando ciertos campos, también en los datos antiguos',
            'Los documentos antiguos se convierten solos a la forma del más reciente',
          ],
          reason: 1,
          why: 'La flexibilidad traslada la responsabilidad a la aplicación: hay una estructura implícita. MongoDB no obliga por defecto a que coincidan los campos ni reescribe los documentos antiguos.',
        },
        {
          type: 'multi',
          q: 'Marca lo que es cierto sobre esta operación de Cosmos DB.',
          code: `var r = await contenedor.ReadItemAsync<Pedido>(
    "pedido-100", new PartitionKey("c-1"));
Console.WriteLine(r.RequestCharge);`,
          options: [
            'Indica tanto el documento como su partición',
            'RequestCharge informa el costo de la operación en RU',
            'Sirve para buscar el pedido en todas las particiones',
            'Es una forma barata de leer un documento cuyo id y clave conoces',
          ],
          answers: [0, 1, 3],
          why: 'Es una lectura puntual: con id y clave de partición va directo al documento, y el costo se mide en RU. No recorre las demás particiones; si la clave es errónea, no encontrará el documento.',
        },
        {
          type: 'choice',
          q: 'Con esta consulta, ¿qué ocurre con los productos que no tienen el atributo talla?',
          code: `var lista = await productos
    .Find(p => p.Atributos["talla"] == "M")
    .ToListAsync();`,
          options: [
            'Se añaden con talla M por defecto',
            'Simplemente no aparecen en el resultado',
            'La consulta falla porque todos deben tener los mismos campos',
            'Aparecen al final con la talla vacía',
          ],
          answer: 1,
          why: 'El filtro se evalúa en la base: un documento sin ese campo no es igual a "M". No se completa ni falla, porque los documentos de una colección pueden tener campos distintos.',
        },
      ],
      exercise: {
        type: 'output',
        prompt: 'Este programa imita una colección con documentos de formas distintas. Escribe la salida exacta.',
        code: `var docs = new List<Dictionary<string, string>>
{
    new() { ["nombre"] = "Camiseta", ["talla"] = "M" },
    new() { ["nombre"] = "Laptop" },
    new() { ["nombre"] = "Gorra", ["talla"] = "" },
    new() { ["nombre"] = "Short", ["talla"] = "M" },
};

var conTalla = docs.Where(d => d.ContainsKey("talla")).ToList();
Console.WriteLine(conTalla.Count);
foreach (var d in docs.Where(d => d.GetValueOrDefault("talla") == "M"))
    Console.WriteLine(d["nombre"]);
Console.WriteLine(docs[1].GetValueOrDefault("talla", "sin talla"));`,
        answer: '3\nCamiseta\nShort\nsin talla',
        why: 'Un campo presente pero vacío (Gorra) no es lo mismo que un campo ausente (Laptop). Solo Camiseta y Short tienen talla M, y para el campo que falta se usa el valor alternativo.',
      },
    },
  },

  exam: [
    {
      type: 'case',
      scenario: 'Una pantalla de clientes tarda cinco segundos. Los registros muestran una consulta de clientes y 300 consultas casi iguales de pedidos, cada una de ellas rápida.',
      q: '¿Qué corriges primero?',
      options: [
        'Traer lo necesario en una consulta con proyección o carga anticipada',
        'Crear más índices hasta que cada una de las 301 consultas sea instantánea',
        'Cambiar las 301 consultas a Dapper para reducir el trabajo en .NET',
        'Poner el nivel SERIALIZABLE para que las consultas se agrupen',
      ],
      answer: 0,
      why: 'El problema es la cantidad de viajes (N+1). Un índice o Dapper pueden abaratar cada uno, pero siguen siendo 301. El aislamiento no agrupa consultas.',
    },
    {
      type: 'case',
      scenario: 'Dos cajeros venden la última unidad casi a la vez. Cada petición lee Stock = 1, comprueba que alcanza y guarda Stock = 0. Se venden dos unidades.',
      q: '¿Qué protección encaja con EF Core sin mantener la fila bloqueada mientras se atiende al cliente?',
      options: [
        'Guardar el stock en IMemoryCache y comprobarlo allí',
        'Añadir RowVersion y tratar la excepción releyendo el stock antes de decidir',
        'Leer el producto con AsNoTracking para que cada cajero obtenga siempre el dato más reciente',
        'Crear un índice clustered sobre la columna Stock',
      ],
      answer: 1,
      why: 'La segunda escritura encuentra otra versión y falla; al releer verá que no queda stock. AsNoTracking no impide que cambie después de leer, una copia en caché lo empeora y un índice no controla concurrencia.',
    },
    {
      type: 'case',
      scenario: 'Un reporte lee filas grandes por FechaVenta. El plan muestra un índice por esa fecha seguido de miles de Key Lookup. Solo necesitas Fecha, Total y SucursalId.',
      q: '¿Qué pruebas?',
      options: [
        'Incluir Total y SucursalId en ese índice non-clustered',
        'Pasar la misma consulta a Dapper sin tocar nada más',
        'Separar Total y SucursalId en otra tabla para evitar búsquedas',
        'Eliminar la clave primaria para que desaparezcan los Lookup',
      ],
      answer: 0,
      why: 'Los Key Lookup vuelven a la tabla por las columnas que faltan. Cubrirlas en el índice los evita. Dapper envía el mismo SQL, separar la tabla añade joins y quitar la clave primaria elimina una garantía importante.',
    },
    {
      type: 'case',
      scenario: 'Guardas en Redis el detalle de cada producto. Un administrador cambia el nombre: la base se actualiza, pero la tienda muestra el anterior durante una hora, que es la caducidad.',
      q: '¿Qué cambio aplicas?',
      options: [
        'Borrar la clave antes de saber si se modificará algo, y quitar la caducidad',
        'Tras guardar en la base, borrar la clave de ese producto y mantener una caducidad',
        'Vaciar todas las claves de Redis cada vez que alguien lee cualquier producto de la tienda',
        'Añadir RowVersion, que actualizará Redis automáticamente',
      ],
      answer: 1,
      why: 'Invalidar tras la escritura hace que la siguiente lectura cargue el nombre nuevo, y la caducidad cubre fallos. RowVersion protege la fila de la base y no sabe nada de Redis.',
    },
    {
      type: 'case',
      scenario: 'Un catálogo guarda ropa, libros y electrónicos, cada uno con atributos muy distintos. Casi siempre se lee un producto completo. Los pagos requieren transacciones y reportes entre muchas tablas.',
      q: '¿Qué diseño es defendible?',
      options: [
        'Todo en documentos, porque así ya no existen relaciones',
        'Catálogo en una base de documentos y pagos en una base relacional',
        'Todo en una sola tabla de SQL con una columna por cada atributo posible',
        'Pagos solo en una caché y catálogo en archivos de texto',
      ],
      answer: 1,
      why: 'Cada parte tiene necesidades distintas y pueden convivir. Los documentos no eliminan las relaciones, una tabla gigante genera columnas vacías y una caché no es un almacén fiable de pagos.',
    },
    {
      type: 'truefalse',
      q: 'Guardar el precio de venta en cada línea de pedido es una desnormalización incorrecta cuando Productos ya tiene un precio.',
      answer: false,
      reasons: [
        'Es correcto porque el precio de la venta es un hecho distinto del precio actual',
        'Es correcto porque SQL Server sincroniza ambos precios automáticamente',
        'Es correcto porque la 1FN obliga a repetir toda columna numérica',
      ],
      reason: 0,
      why: 'La afirmación es falsa: el precio histórico pertenece a la línea y no debe cambiar al modificar el catálogo. No hay sincronización automática ni la 1FN exige repetir nada.',
    },
    {
      type: 'truefalse',
      q: 'Subir todas las transacciones a SERIALIZABLE es una forma segura de acabar con los deadlocks.',
      answer: false,
      reasons: [
        'SERIALIZABLE permite lecturas sucias y por eso genera más conflictos',
        'Proteger más puede retener bloqueos más tiempo o sobre más datos, y aumentar esperas',
        'SERIALIZABLE solo afecta a los índices non-clustered',
      ],
      reason: 1,
      why: 'Más aislamiento no evita cruces y puede favorecerlos. Se atacan con un orden consistente, transacciones cortas, índices adecuados y reintentos. SERIALIZABLE no permite lecturas sucias.',
    },
    {
      type: 'truefalse',
      q: 'Una consulta de EF Core con AsNoTracking puede seguir sufriendo N+1.',
      answer: true,
      reasons: [
        'AsNoTracking activa automáticamente la carga perezosa',
        'No seguir cambios no reduce las consultas que tu bucle manda a la base',
        'AsNoTracking obliga a dividir cada join en varias consultas',
      ],
      reason: 1,
      why: 'Si dentro de un bucle consultas los datos de cada elemento, habrá un viaje por elemento, con o sin tracking. AsNoTracking no activa carga perezosa ni divide joins.',
    },
    {
      type: 'multi',
      q: 'Un endpoint de solo lectura es lento. Marca las acciones razonables antes de reescribirlo con Dapper.',
      options: [
        'Revisar el SQL generado y cuántas consultas hace',
        'Mirar el plan de ejecución con una cantidad de datos realista',
        'Pedir solo las columnas que usa la respuesta',
        'Crear un índice en cada columna de todas las tablas',
      ],
      answers: [0, 1, 2],
      why: 'Primero hay que saber dónde se va el tiempo y reducir trabajo innecesario. Indexar todo sin medir encarece cada escritura y puede no ayudar a la consulta lenta.',
    },
    {
      type: 'multi',
      q: 'Marca las situaciones en las que servir una copia vieja puede causar un daño que conviene evitar.',
      options: [
        'Comprobar el saldo antes de aceptar un retiro',
        'Mostrar la lista de países en un formulario',
        'Reservar la última plaza disponible de un vuelo',
        'Mostrar el texto de la página de ayuda',
      ],
      answers: [0, 2],
      why: 'Las decisiones sobre dinero o existencias necesitan el dato actual y protección de concurrencia. Listas y textos que cambian poco son buenos candidatos para caché.',
    },
    {
      type: 'multi',
      q: 'Una transferencia resta saldo, suma saldo y registra un movimiento. Marca lo que ayuda a hacerla fiable.',
      options: [
        'Agrupar los tres cambios en una transacción corta',
        'Confirmar cada cambio por separado para soltar antes los bloqueos',
        'Ante un deadlock, repetir la transacción completa un número limitado de veces',
        'Pedir confirmación al usuario con la transacción todavía abierta',
      ],
      answers: [0, 2],
      why: 'Los cambios deben ocurrir todos o ninguno, y ante un 1205 se repite todo. Confirmar por partes deja transferencias a medias; esperar al usuario retiene bloqueos demasiado tiempo.',
    },
    {
      type: 'choice',
      q: 'El nombre de la sucursal se guarda también en cada venta. Alguien ejecuta esto. ¿Qué queda?',
      code: `-- La sucursal 3 se llama N'Centro' y tiene 500 ventas
UPDATE Sucursales SET Nombre = N'Plaza' WHERE Id = 3;`,
      options: [
        'Las 500 ventas cambian solas porque comparten SucursalId',
        'La sucursal dice Plaza, pero las copias de las ventas siguen diciendo Centro',
        'El UPDATE falla porque existe una copia del nombre',
        'Las ventas quedan con NULL hasta volver a consultarlas',
      ],
      answer: 1,
      why: 'UPDATE cambia solo las filas de la tabla indicada; una clave foránea no propaga otras columnas. Es la anomalía de actualización que se evita guardando el nombre una sola vez.',
    },
    {
      type: 'choice',
      q: '¿Cuántas consultas a la base provoca aproximadamente este código si hay 40 categorías?',
      code: `var categorias = db.Categorias.ToList();
foreach (var c in categorias)
    Console.WriteLine(db.Productos.Count(p => p.CategoriaId == c.Id));`,
      options: ['1', '2', '40', '41'],
      answer: 3,
      why: 'Una consulta carga las categorías y cada llamada a Count envía otra: 1 + 40. Una proyección con el conteo lo resolvería en una sola.',
    },
    {
      type: 'choice',
      q: 'La clave de caché es correcta y el precio está guardado. ¿Qué verá la siguiente petición?',
      code: `db.Productos.Single(p => p.Id == 7).Precio = 90;
db.SaveChanges();
// no se hace nada con la caché "precio:7", que contiene 80`,
      options: [
        '90, porque SaveChanges invalida las claves relacionadas',
        '80, hasta que la copia se borre o caduque',
        '90, porque cache-aside comprueba la base en cada acierto',
        'Un error de concurrencia al leer la caché',
      ],
      answer: 1,
      why: 'La caché no sabe que la base cambió. En un acierto, cache-aside devuelve la copia sin consultar la base. La invalidación es responsabilidad de tu código.',
    },
    {
      type: 'choice',
      q: '¿Qué riesgo introduce Dapper en este método, que antes usaba EF Core con RowVersion?',
      code: `await conexion.ExecuteAsync(
    "UPDATE Productos SET Stock = @stock WHERE Id = @id",
    new { stock, id });`,
      options: [
        'Permite inyección SQL a través de @stock',
        'Puede pisar cambios ajenos, porque el SQL no comprueba la versión',
        'Impide que SQL Server cambie la columna rowversion',
        'Carga todos los productos con carga perezosa',
      ],
      answer: 1,
      why: 'La comprobación de versión la añadía EF Core. Con SQL propio debes poner AND Version = @version y revisar las filas afectadas. Los parámetros evitan la inyección y SQL Server sigue cambiando rowversion.',
    },
    {
      type: 'choice',
      q: 'En una base de documentos, el nombre de cada cliente se incrusta en todos sus pedidos. ¿Cuál es el coste principal si el nombre actual debe verse en todos?',
      options: [
        'Leer un pedido requiere siempre un join con clientes',
        'Un cambio de nombre obliga a actualizar muchos documentos',
        'No se pueden buscar pedidos por el identificador del cliente',
        'Cada cliente solo puede tener un pedido en la colección',
      ],
      answer: 1,
      why: 'Incrustar facilita leer el pedido completo, pero repite datos compartidos. Es el mismo problema que la desnormalización en tablas. Si el nombre debe reflejar el actual, conviene una referencia o un proceso fiable de actualización.',
    },
  ],
};
