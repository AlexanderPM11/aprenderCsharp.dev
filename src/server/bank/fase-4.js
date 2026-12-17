// Banco de evaluaciones de la fase 4: arquitectura y patrones. Solo se corrige en el servidor.
const raw = String.raw;

export default {
  lessons: {
    // 1. Clean Architecture y hexagonal
    1: {
      questions: [
        {
          type: 'case',
          scenario: 'En una revisión ves que el proyecto Domain de una tienda usa Entity Framework Core para comprobar, dentro de la clase Pedido, si el cliente tiene deudas. El equipo quiere probar esa regla sin base de datos.',
          q: '¿Qué cambio propones?',
          options: [
            'Mover la clase Pedido completa a Infrastructure, que es donde ya vive el acceso a datos',
            'Obtener el dato con un puerto desde el caso de uso y entregárselo a la regla del Pedido',
            'Dejarlo en Domain y crear una base de datos pequeña que se use solo en las pruebas',
            'Pasar la regla a la API, para comprobar las deudas antes de llamar al caso de uso',
          ],
          answer: 1,
          why: 'El caso de uso pide el dato a través de una interfaz y la regla trabaja con valores. Mover Pedido a Infrastructure o la regla a la API saca el negocio del centro.',
        },
        {
          type: 'case',
          scenario: 'Tu equipo debe crear en dos semanas una herramienta interna con dos pantallas: ver y editar una lista de oficinas. No hay reglas especiales y nadie prevé ampliarla.',
          q: '¿Qué estructura elegirías?',
          options: [
            'Cuatro proyectos con puertos para cada tabla, porque así está lista para crecer',
            'Hexagonal con dos adaptadores por puerto, para poder cambiar de base de datos',
            'Una estructura simple, separando capas más adelante si aparecen reglas de verdad',
            'Todas las reglas dentro de la base de datos, para escribir la menor cantidad de C#',
          ],
          answer: 2,
          why: 'Las capas cuestan archivos y pasos. Compensan cuando hay reglas que proteger y el programa vivirá años. Prepararse para un crecimiento imaginario es pagar sin recibir nada.',
        },
        {
          type: 'choice',
          q: 'Este código está en el proyecto Application. ¿Qué problema tiene?',
          code: raw`public class RegistrarPedido
{
    public void Ejecutar(Pedido pedido)
    {
        var repositorio = new RepositorioSqlServer(); // clase de Infrastructure
        repositorio.Guardar(pedido);
    }
}`,
          options: [
            'El caso de uso depende de un detalle técnico y no se puede probar con un sustituto',
            'Un caso de uso nunca debe guardar datos, porque eso le corresponde a la capa API',
            'Falta que Pedido herede de RepositorioSqlServer para poder guardarse solo',
            'El repositorio debería crearse en Domain y pasarse desde allí a Application',
          ],
          answer: 0,
          why: 'Con new, Application queda atado a SQL Server. Debe recibir una interfaz (puerto); la implementación se conecta al arrancar, en la API.',
        },
        {
          type: 'choice',
          q: 'Quieres probar RegistrarPedido sin base de datos. ¿Qué parte del código lo permite?',
          code: raw`public interface IRepositorioPedidos { void Guardar(Pedido pedido); }

public class RegistrarPedido(IRepositorioPedidos repositorio)
{
    public void Ejecutar(decimal total) => repositorio.Guardar(new Pedido(total));
}`,
          options: [
            'Que el método Ejecutar no devuelve nada, así que no puede fallar en una prueba',
            'Que Pedido se crea dentro del método, así que la base de datos no participa',
            'Que la clase es pública, así que la prueba puede cambiar su código interno',
            'Que recibe una interfaz, así que la prueba puede pasarle un adaptador en memoria',
          ],
          answer: 3,
          why: 'El puerto es el punto de cambio: en producción entra un adaptador de base de datos y en la prueba uno en memoria, sin tocar el caso de uso.',
        },
        {
          type: 'multi',
          q: 'Marca todas las dependencias que rompen la regla de dependencia de Clean Architecture.',
          options: [
            'Domain referencia a Infrastructure para guardar pedidos',
            'Infrastructure referencia a Application para cumplir sus interfaces',
            'Application referencia a la API para construir las respuestas web',
            'La API referencia a Application para ejecutar un caso de uso',
            'Domain usa clases de ASP.NET Core para leer la petición',
          ],
          answers: [0, 2, 4],
          why: 'Las dependencias apuntan hacia adentro. Infrastructure hacia Application y API hacia Application son correctas; que el centro mire hacia fuera no lo es.',
        },
        {
          type: 'truefalse',
          q: 'Si mañana cambias SQL Server por otra base de datos y las capas están bien separadas, las reglas de Domain no deberían cambiar.',
          answer: true,
          reasons: [
            'Porque Domain genera automáticamente el SQL que necesita cada base de datos',
            'Porque Domain no conoce la base de datos: eso vive en un adaptador fuera del centro',
            'Porque todas las bases de datos se usan con el mismo código y no hay que adaptar nada',
          ],
          reason: 1,
          why: 'Lo que cambia es el adaptador de Infrastructure. Las bases de datos sí se diferencian, pero la diferencia queda encerrada fuera del centro.',
        },
      ],
      exercise: {
        type: 'output',
        prompt: '¿Qué escribe este programa? Escribe la salida exacta.',
        code: raw`var memoria = new Memoria();
var caso = new Registrar(memoria);
Console.WriteLine(caso.Ejecutar(10));
Console.WriteLine(caso.Ejecutar(0));
Console.WriteLine(caso.Ejecutar(5));
Console.WriteLine(memoria.Datos.Count + " " + memoria.Datos.Sum());

public interface IAlmacen { void Guardar(int total); }
public class Registrar(IAlmacen almacen)
{
    public string Ejecutar(int total)
    {
        if (total <= 0) return "no";
        almacen.Guardar(total);
        return "ok " + total;
    }
}
public class Memoria : IAlmacen
{
    public List<int> Datos { get; } = [];
    public void Guardar(int total) => Datos.Add(total);
}`,
        answer: 'ok 10\nno\nok 5\n2 15',
        why: 'El caso de uso usa el puerto IAlmacen y no llama a Guardar cuando el total no es válido. Por eso el adaptador solo tiene 10 y 5.',
      },
    },

    // 2. DDD táctico
    2: {
      questions: [
        {
          type: 'case',
          scenario: 'En un sistema de envíos, dos paquetes pueden tener el mismo destinatario, peso y dirección. Aun así, cada uno se rastrea por separado y su dirección puede corregirse durante el viaje.',
          q: '¿Cómo modelas el paquete?',
          options: [
            'Como value object, porque sus datos describen por completo qué paquete es',
            'Como evento de dominio, porque el paquete cambia a lo largo del viaje',
            'Como entidad con un Id, porque importa cuál es aunque sus datos cambien',
            'Como record sin Id, para que dos paquetes con iguales datos sean el mismo',
          ],
          answer: 2,
          why: 'Hay identidad: dos paquetes idénticos en datos siguen siendo dos. Un value object los confundiría y haría imposible rastrear cada uno.',
        },
        {
          type: 'case',
          scenario: 'Una regla dice que una factura pagada no admite cambios. Sin embargo, aparecen facturas pagadas con líneas nuevas. La clase Factura expone su lista de líneas como una List pública.',
          q: '¿Qué corriges?',
          options: [
            'Ocultar la lista y agregar líneas solo con un método de Factura que revise la regla',
            'Comprobar la regla en cada una de las pantallas antes de tocar la lista pública de líneas',
            'Publicar un evento cuando se agregue una línea, para detectar el error más tarde',
            'Convertir Factura en record, porque un record no permite modificar ninguna lista',
          ],
          answer: 0,
          why: 'La raíz del agregado debe ser la única puerta. Repetir la comprobación en cada pantalla deja huecos, y un record no impide modificar una List que contiene.',
        },
        {
          type: 'choice',
          q: '¿Qué escribe este código?',
          code: raw`var a = new Precio(10m);
var b = new Precio(10m);
var x = new Cliente { Id = 1 };
var y = new Cliente { Id = 1 };
Console.WriteLine((a == b) + " " + (x == y));

public record Precio(decimal Monto);
public class Cliente { public int Id { get; set; } }`,
          options: ['True True', 'True False', 'False True', 'False False'],
          answer: 1,
          why: 'El record compara por contenido. La clase compara si son el mismo objeto: tener el mismo Id no basta salvo que programes esa comparación.',
        },
        {
          type: 'choice',
          q: '¿Qué invariante deja sin proteger este agregado, si un pedido confirmado no puede cambiar?',
          code: raw`public class Pedido
{
    private readonly List<decimal> _lineas = [];
    private bool _confirmado;
    public void Agregar(decimal precio)
    {
        if (_confirmado) throw new InvalidOperationException();
        _lineas.Add(precio);
    }
    public void Quitar(decimal precio) => _lineas.Remove(precio);
    public void Confirmar() => _confirmado = _lineas.Count > 0;
}`,
          options: [
            'Se puede agregar una línea después de confirmar, porque Agregar no lo revisa',
            'Se puede confirmar un pedido vacío, porque Confirmar no cuenta las líneas',
            'Se puede leer la lista privada desde fuera y modificarla sin usar la raíz',
            'Se pueden quitar líneas de un pedido confirmado, incluso hasta dejarlo vacío',
          ],
          answer: 3,
          why: 'Agregar sí comprueba el estado, pero Quitar no. Cada vía de cambio de la raíz debe respetar las reglas; basta una sin revisar para romperlas.',
        },
        {
          type: 'multi',
          q: 'Marca todas las decisiones de diseño correctas en DDD táctico.',
          options: [
            'El pedido guarda el Id del cliente en vez del objeto Cliente completo',
            'Un solo agregado contiene clientes, pedidos y catálogo para asegurar coherencia',
            'El evento se llama PagoRecibido porque cuenta algo que ya ocurrió',
            'El Pedido envía él mismo el correo al confirmarse para no olvidarlo',
            'Dinero es inmutable: sumar dos cantidades crea un objeto nuevo',
          ],
          answers: [0, 2, 4],
          why: 'Los agregados pequeños se relacionan por Id, los eventos van en pasado y los valores no cambian. Un agregado gigante provoca choques, y el pedido no debe saber de correos.',
        },
        {
          type: 'truefalse',
          q: 'Conviene que un solo agregado agrupe todo lo relacionado, porque así se protegen más reglas.',
          answer: false,
          reasons: [
            'Cuanto más grande es, más lento es cargarlo y más chocan los usuarios entre sí',
            'Un agregado solo puede contener value objects y nunca otras entidades',
            'Las reglas de un agregado se comprueban en la base de datos, no en el código',
          ],
          reason: 0,
          why: 'El agregado debe abarcar solo lo que tiene que ser coherente a la vez. Agrandarlo cuesta rendimiento y concurrencia.',
        },
      ],
      exercise: {
        type: 'output',
        prompt: '¿Qué escribe este programa? Escribe la salida exacta.',
        code: raw`var carrito = new Carrito();
carrito.Agregar(4);
carrito.Agregar(6);
carrito.Confirmar();
try { carrito.Agregar(5); }
catch (InvalidOperationException) { Console.WriteLine("rechazado"); }
carrito.Confirmar();
Console.WriteLine(carrito.Total);
foreach (var evento in carrito.Eventos) Console.WriteLine(evento);

public class Carrito
{
    private readonly List<int> _precios = [];
    private bool _confirmado;
    public List<string> Eventos { get; } = [];
    public int Total => _precios.Sum();
    public void Agregar(int precio)
    {
        if (_confirmado) throw new InvalidOperationException();
        _precios.Add(precio);
    }
    public void Confirmar()
    {
        if (_confirmado) return;
        _confirmado = true;
        Eventos.Add("Confirmado " + Total);
    }
}`,
        answer: 'rechazado\n10\nConfirmado 10',
        why: 'La raíz rechaza la línea posterior a la confirmación y la segunda llamada a Confirmar no hace nada, así que hay un solo evento.',
      },
    },

    // 3. CQRS con MediatR, Repository y Unit of Work
    3: {
      questions: [
        {
          type: 'case',
          scenario: 'Una pantalla muestra un listado de ciudades leído de una sola tabla. Un compañero propone repositorio genérico, unidad de trabajo propia, consulta, manejador y tres clases de conversión. El proyecto usa EF Core.',
          q: '¿Qué respondes?',
          options: [
            'Aceptarlo, porque toda lectura necesita pasar por un repositorio y una unidad de trabajo',
            'Aceptarlo sin el manejador, porque CQRS prohíbe que las consultas usen clases propias',
            'Leer directamente con DbContext y añadir capas solo cuando resuelvan un problema real',
            'Usar una segunda base de datos para las lecturas, porque eso es lo que exige CQRS',
          ],
          answer: 2,
          why: 'Una lectura sencilla no gana nada con tantas capas. CQRS no exige repositorios ni dos bases de datos.',
        },
        {
          type: 'case',
          scenario: 'Tienes treinta casos de uso y en todos repites las mismas líneas para validar la entrada y registrar cuánto tardan. El proyecto ya usa MediatR.',
          q: '¿Qué harías?',
          options: [
            'Poner esas líneas en un pipeline behavior que envuelva a todos los manejadores',
            'Copiar las líneas en un repositorio genérico para que se ejecuten al guardar',
            'Hacer que cada manejador herede del anterior para reutilizar sus líneas',
            'Mover la validación y el registro a la base de datos con la unidad de trabajo',
          ],
          answer: 0,
          why: 'Un pipeline behavior se ejecuta antes y después de cada manejador: es el sitio para pasos comunes. El repositorio trata del guardado, no de cada petición.',
        },
        {
          type: 'choice',
          q: '¿Qué defecto de diseño tiene este código desde el punto de vista de CQRS?',
          code: raw`public record ObtenerPedido(int Id) : IRequest<Pedido>;

public class ObtenerHandler(TiendaDb db) : IRequestHandler<ObtenerPedido, Pedido>
{
    public async Task<Pedido> Handle(ObtenerPedido consulta, CancellationToken ct)
    {
        var pedido = await db.Pedidos.SingleAsync(p => p.Id == consulta.Id, ct);
        pedido.VecesVisto++;
        await db.SaveChangesAsync(ct);
        return pedido;
    }
}`,
          options: [
            'Usa DbContext sin repositorio, y CQRS obliga a poner un repositorio en medio',
            'Una consulta está modificando datos, así que leer deja de ser algo sin efectos',
            'Una consulta no puede devolver nada, porque solo los comandos tienen respuesta',
            'El manejador debería llamar a Send sobre sí mismo para leer el pedido dos veces',
          ],
          answer: 1,
          why: 'Se llama Obtener pero cambia datos. Quien la use no esperará escrituras. El cambio pertenece a un comando aparte.',
        },
        {
          type: 'choice',
          q: 'Si la segunda línea de cambios viola una restricción de la base de datos, ¿qué queda guardado?',
          code: raw`db.Pedidos.Add(pedido);
db.Movimientos.Add(movimientoInvalido);
await db.SaveChangesAsync(ct);`,
          options: [
            'El pedido, porque se agregó antes y cada Add escribe de inmediato',
            'El pedido, porque SaveChanges guarda línea por línea hasta el primer fallo',
            'El movimiento, porque SaveChanges guarda primero lo último que se agregó',
            'Nada, porque SaveChanges guarda los cambios pendientes como una sola unidad',
          ],
          answer: 3,
          why: 'Add solo anota el cambio. SaveChanges actúa como unidad de trabajo: se guardan todos o ninguno.',
        },
        {
          type: 'multi',
          q: 'Marca todas las afirmaciones correctas sobre estas piezas.',
          options: [
            'Se puede aplicar CQRS sin MediatR, con clases separadas para leer y escribir',
            'MediatR envía cada petición a otro servidor a través de la red',
            'DbSet se parece a un repositorio y SaveChanges a una unidad de trabajo',
            'Una crítica a MediatR es que cuesta más seguir el camino del código',
            'CQRS obliga a tener una base para escribir y otra para leer',
          ],
          answers: [0, 2, 3],
          why: 'MediatR trabaja dentro de tu programa, y CQRS es una separación del código que no exige dos bases.',
        },
        {
          type: 'truefalse',
          q: 'Un repositorio propio sobre EF Core puede añadir código sin aportar ningún beneficio.',
          answer: true,
          reasons: [
            'Porque EF Core no permite usar DbContext desde dentro de otra clase',
            'Porque los repositorios solo sirven con bases de datos que no usan SQL',
            'Porque DbSet ya se parece a un repositorio y la capa extra puede limitarse a reenviar',
          ],
          reason: 2,
          why: 'Aporta cuando agrupa consultas importantes o aísla agregados con reglas. Si solo reenvía llamadas, es una capa sin beneficio.',
        },
      ],
      exercise: {
        type: 'order',
        prompt: 'Ordena lo que ocurre al ejecutar un comando que confirma un pedido.',
        lines: [
          'La API crea el objeto ConfirmarPedido y llama a Send',
          'MediatR localiza el manejador de ConfirmarPedido y lo ejecuta',
          'El manejador pide el pedido al repositorio',
          'El pedido cargado comprueba sus reglas y cambia a confirmado',
          'La unidad de trabajo guarda los cambios pendientes',
          'La API devuelve la respuesta de éxito al cliente',
        ],
        why: 'Cada paso necesita el anterior: no se puede cambiar un pedido sin cargarlo, ni guardar el cambio antes de hacerlo, ni confirmar el éxito antes de guardar.',
      },
    },

    // 4. Patrones de diseño
    4: {
      questions: [
        {
          type: 'case',
          scenario: 'Un cálculo de comisiones tiene un switch con ocho tipos de cliente, y el mismo switch está copiado en tres sitios. Cada mes aparece un tipo nuevo y alguien olvida actualizar una copia.',
          q: '¿Qué diseño reduce ese problema?',
          options: [
            'Un Singleton que guarde el tipo de cliente actual para las tres copias',
            'Un Strategy por tipo y una Factory que sea el único sitio donde se elige',
            'Un Adapter alrededor de cada switch para que todos tengan la misma forma',
            'Un Observer que avise a las tres copias cuando cambie la lista de tipos',
          ],
          answer: 1,
          why: 'Cada forma de calcular queda en su clase y la elección en un solo lugar. Los otros patrones no eliminan la decisión duplicada.',
        },
        {
          type: 'case',
          scenario: 'Vas a cambiar de proveedor de mensajes de texto. El nuevo trae una librería cuyos métodos tienen otros nombres y piden el teléfono en otro formato. Tu programa usa la interfaz IMensajes en muchos sitios.',
          q: '¿Qué haces?',
          options: [
            'Modificar todos los sitios que usan IMensajes para llamar a la librería nueva',
            'Crear un Decorator de la librería nueva que añada los métodos que faltan',
            'Registrar la librería como Singleton para que acepte las llamadas antiguas',
            'Escribir un Adapter que cumpla IMensajes y traduzca hacia la librería nueva',
          ],
          answer: 3,
          why: 'Adapter convierte una forma en otra y el resto del programa no cambia. Decorator conserva la misma interfaz; no sirve para traducir una distinta.',
        },
        {
          type: 'choice',
          q: '¿Qué escribe este código?',
          code: raw`ITexto t = new Corchetes(new Mayusculas(new Simple()));
Console.WriteLine(t.Dar("ana"));

public interface ITexto { string Dar(string s); }
public class Simple : ITexto { public string Dar(string s) => s; }
public class Mayusculas(ITexto interior) : ITexto
{
    public string Dar(string s) => interior.Dar(s).ToUpper() + "!";
}
public class Corchetes(ITexto interior) : ITexto
{
    public string Dar(string s) => "[" + interior.Dar(s) + "]";
}`,
          options: ['[ana]!', '[ANA]!', '[ANA!]', '[ANA]'],
          answer: 2,
          why: 'El decorador exterior llama al de dentro, que pone mayúsculas y añade el signo. Después Corchetes rodea todo ese resultado.',
        },
        {
          type: 'choice',
          q: '¿Qué riesgo tiene esta clase registrada como Singleton en una aplicación web?',
          code: raw`public class Carrito
{
    private readonly List<string> _productos = [];
    public void Agregar(string producto) => _productos.Add(producto);
    public IReadOnlyList<string> Ver() => _productos;
}
// builder.Services.AddSingleton<Carrito>();`,
          options: [
            'Todos los usuarios comparten el mismo carrito y pueden modificarlo a la vez',
            'Cada petición recibe un carrito vacío y los productos se pierden al instante',
            'La lista privada impide que la inyección de dependencias cree el objeto',
            'El carrito solo podrá guardar un producto, porque existe una sola instancia',
          ],
          answer: 0,
          why: 'Hay un único objeto para toda la aplicación: mezcla datos de personas distintas y, además, List no está preparada para cambios simultáneos.',
        },
        {
          type: 'multi',
          q: 'Marca todas las situaciones en las que Observer (eventos) encaja bien.',
          options: [
            'Varias partes deben reaccionar cuando un pedido se envía',
            'Necesitas el resultado de un cálculo antes de continuar',
            'Quieres añadir reacciones sin modificar la clase que avisa',
            'Debes traducir los métodos de una librería a tu interfaz',
            'La clase que avisa no debe conocer a quienes reaccionan',
          ],
          answers: [0, 2, 4],
          why: 'Observer reparte un aviso a interesados que se apuntan. Para obtener un resultado usa una llamada normal, y para traducir usa Adapter.',
        },
        {
          type: 'truefalse',
          q: 'Conviene aplicar patrones desde el principio en cada clase, por si el programa crece.',
          answer: false,
          reasons: [
            'Cada patrón añade clases y rodeos que solo compensan ante un problema presente',
            'Los patrones solo se pueden aplicar cuando el programa ya está publicado',
            'C# no permite combinar varios patrones dentro del mismo proyecto',
          ],
          reason: 0,
          why: 'Un patrón es la solución a un problema concreto. Sin problema, solo hay complejidad.',
        },
      ],
      exercise: {
        type: 'output',
        prompt: '¿Qué escribe este programa? Escribe la salida exacta.',
        code: raw`var caja = new Caja();
caja.Cobrado += m => Console.WriteLine("Correo " + m);
caja.Cobrado += m => Console.WriteLine("Puntos " + m / 10);
caja.Cobrar(new ConImpuesto(new Base()), 100);
caja.Cobrar(new Base(), 50);

public interface IPrecio { int Calcular(int monto); }
public class Base : IPrecio { public int Calcular(int monto) => monto; }
public class ConImpuesto(IPrecio interior) : IPrecio
{
    public int Calcular(int monto) => interior.Calcular(monto) + 18;
}
public class Caja
{
    public event Action<int>? Cobrado;
    public void Cobrar(IPrecio precio, int monto)
    {
        var total = precio.Calcular(monto);
        Console.WriteLine("Total " + total);
        Cobrado?.Invoke(total);
    }
}`,
        answer: 'Total 118\nCorreo 118\nPuntos 11\nTotal 50\nCorreo 50\nPuntos 5',
        why: 'El decorador suma 18 solo en el primer cobro. Los observadores se ejecutan en el orden en que se apuntaron, y la división entre enteros descarta los decimales.',
      },
    },

    // 5. Mensajería y Outbox
    5: {
      questions: [
        {
          type: 'case',
          scenario: 'Tras un reinicio del servicio de cobros, algunos clientes recibieron dos cargos. El broker volvió a entregar mensajes cuya confirmación no había llegado.',
          q: '¿Qué corrección aplicas?',
          options: [
            'Cambiar de RabbitMQ a Azure Service Bus, que nunca repite ningún mensaje',
            'Registrar la operación ya cobrada y no repetirla si el mensaje llega otra vez',
            'Publicar cada mensaje dos veces y quedarse solamente con el que llegue en segundo lugar',
            'Quitar la cola y confiar en que el consumidor esté siempre encendido',
          ],
          answer: 1,
          why: 'La entrega repetida es posible con cualquier broker, así que el consumidor debe ser idempotente: reconocer la operación y no cobrar de nuevo.',
        },
        {
          type: 'case',
          scenario: 'Un usuario pulsa "Iniciar sesión". Tu API necesita que otro servicio le diga en ese momento si la contraseña es correcta para poder responder.',
          q: '¿Cómo comunicas los dos programas?',
          options: [
            'Publicando un mensaje y respondiendo antes de conocer el resultado',
            'Guardando la petición en un Outbox para validarla unas horas después',
            'Con una llamada directa, porque la respuesta se necesita ahora mismo',
            'Con consistencia eventual, permitiendo entrar y comprobando después',
          ],
          answer: 2,
          why: 'La mensajería es para lo que puede esperar. Aquí no se puede continuar sin la respuesta, y dejar entrar antes de comprobar sería inseguro.',
        },
        {
          type: 'choice',
          q: 'Está configurado el Outbox de bus de MassTransit. ¿Qué ocurre con el mensaje de este código?',
          code: raw`db.Pedidos.Add(pedido);
await db.SaveChangesAsync(ct);
await publicador.Publish(new PedidoCreado(pedido.Numero), ct);
// aquí termina el caso de uso`,
          options: [
            'Se envía al instante, porque el Outbox solo afecta a lo anterior al guardado',
            'Se envía dos veces, una con el primer guardado y otra al publicar',
            'Se guarda junto al pedido, porque el primer SaveChanges lo espera',
            'No llega a enviarse, porque queda pendiente sin un guardado posterior',
          ],
          answer: 3,
          why: 'Con el Outbox, Publish solo anota el mensaje en el DbContext. Hay que publicar antes de SaveChanges para que pedido y mensaje entren juntos.',
        },
        {
          type: 'choice',
          q: '¿Qué puede salir mal con este código si no hay Outbox?',
          code: raw`await db.SaveChangesAsync(ct);      // guarda el pedido
await publicador.Publish(evento, ct); // avisa a los demás`,
          options: [
            'Si el programa cae entre ambas líneas, hay pedido pero nadie recibe el aviso',
            'El aviso llega antes de que exista el pedido, porque Publish se ejecuta primero',
            'El pedido se borra solo si Publish falla, porque ambas comparten transacción',
            'No hay ningún riesgo, porque await garantiza que las dos líneas se completen',
          ],
          answer: 0,
          why: 'Son dos escrituras independientes. await ordena la espera, pero no convierte dos operaciones en una: ese es el problema de la doble escritura.',
        },
        {
          type: 'multi',
          q: 'Marca todos los efectos que debes esperar al pasar de llamadas directas a mensajería.',
          options: [
            'Los datos de otros servicios pueden tardar un poco en actualizarse',
            'Un mensaje podría entregarse más de una vez',
            'El productor conoce al instante el resultado de cada consumidor',
            'Un consumidor apagado puede procesar lo pendiente al volver',
            'Los errores dejan de existir porque el broker lo reintenta todo',
          ],
          answers: [0, 1, 3],
          why: 'Se gana independencia y se asumen retrasos y repetidos. El productor no espera resultados, y lo que falla siempre acaba en una cola de errores.',
        },
        {
          type: 'truefalse',
          q: 'Con el patrón Outbox el consumidor ya no necesita protegerse de mensajes repetidos.',
          answer: false,
          reasons: [
            'El Outbox impide que el mensaje salga mientras el consumidor está encendido',
            'El envío puede reintentarse y el mismo mensaje puede llegar otra vez',
            'El Outbox solo funciona en memoria y pierde todo al reiniciar',
          ],
          reason: 1,
          why: 'El Outbox asegura que el mensaje no se pierda, no que llegue una sola vez desde el punto de vista del consumidor.',
        },
      ],
      exercise: {
        type: 'order',
        prompt: 'Ordena el recorrido de un aviso con el patrón Outbox.',
        lines: [
          'El caso de uso prepara el pedido y publica el aviso',
          'Una sola transacción guarda el pedido y el aviso en la base de datos',
          'El proceso de envío lee el aviso pendiente de la tabla',
          'El broker recibe el aviso y lo deja en la cola',
          'El consumidor toma el aviso y envía el correo',
        ],
        why: 'El aviso primero queda guardado junto al pedido; solo después puede leerse, llegar al broker y ser consumido.',
      },
    },

    // 6. Microservicios, YARP y Polly
    6: {
      questions: [
        {
          type: 'case',
          scenario: 'Dos personas lanzarán en tres meses un sistema de reservas. No saben aún qué partes crecerán. Proponen ocho microservicios porque es lo moderno.',
          q: '¿Qué recomiendas?',
          options: [
            'Ocho microservicios, porque separar después un programa es imposible',
            'Dos microservicios por persona, para repartir bien el trabajo de red',
            'Un monolito modular, extrayendo servicios cuando aparezca una necesidad',
            'Un monolito sin módulos, porque las fronteras solo sirven entre servicios',
          ],
          answer: 2,
          why: 'Un equipo pequeño no puede pagar la red, los datos repartidos y la vigilancia. Los módulos bien separados dejan abierta la puerta a extraerlos.',
        },
        {
          type: 'case',
          scenario: 'Tu servicio cobra con un proveedor externo. A veces la respuesta se pierde aunque el cobro sí se hizo. Alguien propone añadir tres reintentos automáticos.',
          q: '¿Qué haces antes de activarlos?',
          options: [
            'Asegurar que cada cobro lleve una clave que el proveedor reconozca si se repite',
            'Subir bastante el número de reintentos, para que alguno de ellos reciba por fin la respuesta',
            'Quitar el timeout, para que la primera llamada espere todo lo necesario',
            'Poner un API Gateway delante, porque este evita los cobros duplicados',
          ],
          answer: 0,
          why: 'Reintentar algo que cambia datos duplica el efecto salvo que la operación sea idempotente. Esperar más o añadir un gateway no lo resuelve.',
        },
        {
          type: 'choice',
          q: 'El proveedor tarda 3 segundos en cada intento. ¿Qué efecto tiene este orden?',
          code: raw`new ResiliencePipelineBuilder()
    .AddTimeout(TimeSpan.FromSeconds(2))
    .AddRetry(new RetryStrategyOptions { MaxRetryAttempts = 3 })
    .Build();`,
          options: [
            'Cada uno de los cuatro intentos tiene sus propios 2 segundos de margen para responder',
            'El límite de 2 segundos envuelve a todos los intentos juntos, no a cada uno',
            'El retry anula al timeout y se espera a que responda el primer intento',
            'El timeout solo se aplica al último intento, cuando ya no quedan más',
          ],
          answer: 1,
          why: 'Lo que se añade primero envuelve a lo demás. Aquí todo, reintentos incluidos, comparte un único límite. Para un límite por intento, el timeout va después del retry.',
        },
        {
          type: 'choice',
          q: 'El gateway usa esta única ruta. ¿Qué pasa con una petición GET /pagos/7?',
          code: raw`"Routes": {
  "pedidos": {
    "ClusterId": "servicio-pedidos",
    "Match": { "Path": "/pedidos/{**resto}" }
  }
}`,
          options: [
            'Se reenvía a servicio-pedidos, porque es el único cluster que existe',
            'Se reenvía a servicio-pedidos cambiando antes /pagos por /pedidos',
            'El gateway crea un cluster de pagos a partir del nombre de la dirección',
            'No coincide con la ruta, así que el gateway no la reenvía a ese servicio',
          ],
          answer: 3,
          why: 'Cada ruta solo atiende lo que encaja con su Path. Para los pagos falta otra ruta y su cluster.',
        },
        {
          type: 'multi',
          q: 'Marca todas las afirmaciones correctas sobre un circuit breaker.',
          options: [
            'Mientras está abierto rechaza las llamadas sin contactar al servicio',
            'Tras la pausa deja pasar una prueba para ver si el servicio volvió',
            'Repite la llamada fallida hasta que el servicio responda',
            'Conviene crear uno nuevo en cada petición para empezar limpio',
            'Necesita recordar fallos anteriores, por eso se reutiliza',
          ],
          answers: [0, 1, 4],
          why: 'Repetir es tarea del retry. Un cortacircuitos nuevo en cada petición no recuerda nada y nunca llegaría a abrirse.',
        },
        {
          type: 'truefalse',
          q: 'Dividir un monolito en microservicios hace que el sistema falle menos por sí solo.',
          answer: false,
          reasons: [
            'Aparecen llamadas por red que pueden fallar y hay que protegerlas',
            'Los microservicios no permiten usar reintentos ni tiempos límite',
            'Un fallo en un microservicio siempre apaga a todos los demás',
          ],
          reason: 0,
          why: 'Separar puede aislar fallos si se diseña para ello, pero añade la red como nueva fuente de problemas.',
        },
      ],
      exercise: {
        type: 'output',
        prompt: 'Con Polly 8, ¿qué escribe este programa? Escribe la salida exacta.',
        code: raw`using Polly;
using Polly.Retry;

var politica = new ResiliencePipelineBuilder()
    .AddRetry(new RetryStrategyOptions
    {
        MaxRetryAttempts = 2,
        Delay = TimeSpan.FromMilliseconds(10)
    })
    .Build();
var n = 0;
try
{
    politica.Execute(() =>
    {
        Console.WriteLine("Intento " + ++n);
        throw new HttpRequestException();
    });
}
catch (HttpRequestException)
{
    Console.WriteLine("Fallo tras " + n);
}`,
        answer: 'Intento 1\nIntento 2\nIntento 3\nFallo tras 3',
        why: 'MaxRetryAttempts cuenta los reintentos, no la llamada inicial: 1 + 2 = 3. Cuando se agotan, la excepción llega al código que llamó.',
      },
    },

    // 7. Background jobs
    7: {
      questions: [
        {
          type: 'case',
          scenario: 'Al registrarse, tu web envía un correo dentro de la misma petición. El proveedor de correo a veces tarda 30 segundos o falla, y los correos no deben perderse aunque reinicies la aplicación.',
          q: '¿Qué solución eliges?',
          options: [
            'Lanzar una Task sin esperarla y dejar que termine cuando pueda',
            'Encolar el envío en Hangfire, que lo guarda y lo reintenta si falla',
            'Meter los correos en una lista en memoria que lea un BackgroundService',
            'Subir el tiempo límite de la petición para que el usuario espere más',
          ],
          answer: 1,
          why: 'Hace falta responder rápido y además persistir el trabajo. Una Task suelta o una lista en memoria se pierden al reiniciar.',
        },
        {
          type: 'case',
          scenario: 'Un BackgroundService envía cada noche los recordatorios de pago. Desde que la aplicación corre en tres servidores, cada cliente recibe tres correos.',
          q: '¿Cuál es la explicación y el arreglo?',
          options: [
            'El reloj falla en la nube; hay que usar Task.Delay en lugar de PeriodicTimer',
            'El correo se reintenta solo; hay que quitar el try/catch de cada vuelta',
            'Cada servidor ejecuta su copia; hay que coordinar el trabajo con un almacén común',
            'Falta crear un ámbito; con CreateScope los tres servidores se ponen de acuerdo entre sí',
          ],
          answer: 2,
          why: 'Cada instancia arranca su propio BackgroundService. Un programador de trabajos con almacenamiento compartido, o un registro de lo ya enviado, evita repetirlo.',
        },
        {
          type: 'choice',
          q: 'Con la configuración por defecto, ¿qué pasa si la primera llamada a Procesar lanza una excepción?',
          code: raw`protected override async Task ExecuteAsync(CancellationToken detener)
{
    using var reloj = new PeriodicTimer(TimeSpan.FromMinutes(1));
    while (await reloj.WaitForNextTickAsync(detener))
    {
        await Procesar(detener);
    }
}`,
          options: [
            'Se salta esa vuelta y el reloj vuelve a llamar al minuto siguiente',
            'La excepción se ignora porque ocurre fuera de una petición web',
            'Se reintenta de inmediato hasta que Procesar termine sin errores',
            'La excepción sale de ExecuteAsync y se detiene toda la aplicación',
          ],
          answer: 3,
          why: 'No hay try/catch dentro del bucle. Desde .NET 6 un error que escapa del servicio detiene la aplicación por defecto.',
        },
        {
          type: 'choice',
          q: 'Tu negocio está en una zona con 4 horas menos que UTC. ¿A qué hora local corre este trabajo de Hangfire?',
          code: raw`periodicos.AddOrUpdate<Informes>("cierre", i => i.Generar(), Cron.Daily(2));`,
          options: [
            'A las 22:00 del día anterior, porque las 02:00 se toman en UTC',
            'A las 02:00 locales, porque Hangfire usa la zona de cada usuario',
            'A las 06:00 locales, porque se suman las cuatro horas de diferencia',
            'Cada dos horas, porque el número indica el intervalo de repetición',
          ],
          answer: 0,
          why: 'Si no indicas zona horaria, la hora se interpreta en UTC. Las 02:00 UTC son las 22:00 en una zona cuatro horas por detrás.',
        },
        {
          type: 'multi',
          q: 'Marca todos los defectos o riesgos reales de este servicio registrado con AddHostedService.',
          code: raw`public class Limpieza(TiendaDb db) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken detener)
    {
        while (true)
        {
            await db.Borrar();
            await Task.Delay(TimeSpan.FromHours(1));
        }
    }
}`,
          options: [
            'Retiene un DbContext, de vida corta, dentro de un servicio de vida larga',
            'No atiende la señal de parada al repetir ni al esperar',
            'Task.Delay bloquea un hilo durante una hora completa',
            'Un error al borrar puede detener la aplicación entera',
            'Un BackgroundService no puede usar await dentro de un bucle',
          ],
          answers: [0, 1, 3],
          why: 'Falta crear un ámbito, pasar el CancellationToken y capturar errores. Task.Delay con await espera sin bloquear hilos.',
        },
        {
          type: 'truefalse',
          q: 'Como Hangfire reintenta los trabajos fallidos, conviene escribirlos para que repetirlos no cause daño.',
          answer: true,
          reasons: [
            'Porque Hangfire ejecuta siempre cada trabajo dos veces para comprobarlo',
            'Porque un trabajo puede haber hecho parte de su efecto antes de fallar',
            'Porque los trabajos repetidos se borran de la base antes de ejecutarse',
          ],
          reason: 1,
          why: 'Si envía el correo y luego falla al anotar el envío, el reintento lo mandaría otra vez. La idempotencia protege ese caso.',
        },
      ],
      exercise: {
        type: 'output',
        prompt: '¿Qué escribe este programa? Escribe la salida exacta.',
        code: raw`using var reloj = new PeriodicTimer(TimeSpan.FromMilliseconds(20));
var vuelta = 0;
while (await reloj.WaitForNextTickAsync())
{
    vuelta++;
    try
    {
        if (vuelta == 2) throw new InvalidOperationException();
        Console.WriteLine("hecho " + vuelta);
    }
    catch (InvalidOperationException)
    {
        Console.WriteLine("error " + vuelta);
    }
    if (vuelta == 3) break;
}
Console.WriteLine("fin");`,
        answer: 'hecho 1\nerror 2\nhecho 3\nfin',
        why: 'El try/catch está dentro del bucle, así que el error de la segunda vuelta no detiene las siguientes.',
      },
    },

    // 8. SignalR
    8: {
      questions: [
        {
          type: 'case',
          scenario: 'Los usuarios de un seguimiento de envíos se quejan: tras perder la señal un momento, la página se reconecta pero ya no recibe más cambios. El código usa grupos.',
          q: '¿Qué falta?',
          options: [
            'Volver a unirse al grupo al reconectar y consultar el estado actual',
            'Enviar cada cambio dos veces para que al menos uno llegue a tiempo',
            'Usar Clients.All, porque los demás destinos no admiten reconexión',
            'Desactivar la reconexión automática para conservar la conexión vieja',
          ],
          answer: 0,
          why: 'La conexión nueva no pertenece a los grupos de la anterior, y lo enviado durante el corte no se guardó. Hay que unirse y leer el estado.',
        },
        {
          type: 'case',
          scenario: 'Tu aplicación funcionaba bien con un servidor. Al añadir un segundo, algunos usuarios de un mismo grupo reciben los avisos y otros no.',
          q: '¿Qué solución aplicas?',
          options: [
            'Cambiar WebSockets por polling para que los dos servidores puedan compartir sus grupos',
            'Añadir un backplane o Azure SignalR Service para repartir entre servidores',
            'Crear un grupo distinto en cada petición para refrescar las conexiones',
            'Marcar el hub como Singleton en cada servidor para que sea uno solo',
          ],
          answer: 1,
          why: 'Cada servidor solo conoce sus conexiones. Hace falta un puente común. Un Singleton es único dentro de un proceso, no entre servidores.',
        },
        {
          type: 'choice',
          q: '¿Qué problema de seguridad tiene este hub?',
          code: raw`public class PedidosHub : Hub
{
    public Task Seguir(int id) =>
        Groups.AddToGroupAsync(Context.ConnectionId, "pedido-" + id);
}`,
          options: [
            'El nombre del grupo es texto, así que los mensajes viajan sin cifrar',
            'ConnectionId es la contraseña del usuario y queda expuesta en el grupo',
            'Cualquiera puede pedir un id ajeno y recibir los avisos de ese pedido',
            'Cada llamada a Seguir expulsa a las demás conexiones de ese grupo',
          ],
          answer: 2,
          why: 'El cliente elige el número y nadie comprueba que sea suyo. Hay que exigir inicio de sesión y verificar la propiedad dentro de Seguir.',
        },
        {
          type: 'choice',
          q: 'Tras guardar un cambio en esta ruta, ¿quién recibe el aviso?',
          code: raw`app.MapPost("/pedidos/{id:int}/enviar", async (int id, IHubContext<PedidosHub> hub) =>
{
    await hub.Clients.Group("pedido-" + id).SendAsync("EstadoCambiado", "Enviado");
    return Results.Ok();
});`,
          options: [
            'Solo el navegador que hizo la petición POST a esta dirección',
            'Todos los navegadores conectados al hub, sigan o no ese pedido',
            'Las conexiones que estén o lleguen más tarde al grupo de ese pedido',
            'Las conexiones que en ese momento están en el grupo de ese pedido',
          ],
          answer: 3,
          why: 'Group envía a quienes pertenecen al grupo en ese instante. SignalR no guarda mensajes para quien llegue después.',
        },
        {
          type: 'multi',
          q: 'Marca todos los casos en los que SignalR aporta una ventaja clara.',
          options: [
            'Un chat de soporte entre cliente y agente',
            'Un informe que se consulta una vez al mes',
            'Un mapa con la posición en vivo de un repartidor',
            'Una página de condiciones legales del sitio',
            'Un tablero que cambia cuando otros usuarios editan',
          ],
          answers: [0, 2, 4],
          why: 'Las conexiones abiertas consumen recursos y solo compensan cuando el retraso molesta. Para contenido que casi no cambia basta con cargar la página.',
        },
        {
          type: 'truefalse',
          q: 'Aunque uses SignalR, necesitas guardar el estado de un pedido en otro sitio.',
          answer: true,
          reasons: [
            'Porque SignalR solo permite enviar números y no puede describir un estado',
            'Porque SignalR borra lo guardado cada vez que usa una técnica distinta de WebSockets',
            'Porque SignalR transmite avisos y quien no estaba conectado no los recupera',
          ],
          reason: 2,
          why: 'SignalR es un canal de avisos. La verdad del estado debe estar guardada y consultarse al conectar.',
        },
      ],
      exercise: {
        type: 'order',
        prompt: 'Ordena lo que ocurre para que un navegador vea en vivo que su pedido fue enviado.',
        lines: [
          'El navegador inicia la conexión con el hub',
          'El navegador llama a Seguir con el número del pedido',
          'El hub añade esa conexión al grupo del pedido',
          'La API marca el pedido como enviado y avisa al grupo',
          'El navegador ejecuta su función de EstadoCambiado y actualiza el texto',
        ],
        why: 'Sin conexión no se puede llamar al hub, sin estar en el grupo no llega el aviso y la página solo cambia cuando lo recibe.',
      },
    },
  },

  exam: [
    {
      type: 'case',
      scenario: 'Un caso de uso de Application debe avisar a facturación cuando se confirma un pedido. El equipo quiere que Application siga sin conocer RabbitMQ.',
      q: '¿Qué diseño cumple eso?',
      options: [
        'Crear la conexión a RabbitMQ dentro de la entidad Pedido en Domain',
        'Declarar un puerto para publicar y hacer su adaptador en Infrastructure',
        'Referenciar Infrastructure desde Application y usar su clase concreta',
        'Publicar desde el navegador cuando reciba la respuesta de la API',
      ],
      answer: 1,
      why: 'La mensajería es un detalle técnico: el centro declara lo que necesita y un adaptador lo cumple con RabbitMQ.',
    },
    {
      type: 'case',
      scenario: 'Un pedido confirmado debe generar una factura en otro servicio. Alguna vez el servidor se reinició justo tras guardar y la factura nunca se creó.',
      q: '¿Qué combinación corrige el problema sin crear facturas dobles?',
      options: [
        'Un circuit breaker al publicar y un Singleton que recuerde los pedidos',
        'Publicar el evento antes de guardar el pedido y desactivar los reintentos del consumidor',
        'Outbox para el evento y un consumidor que reconozca pedidos ya facturados',
        'SignalR para avisar a facturación y un repositorio en memoria allí',
      ],
      answer: 2,
      why: 'El Outbox evita perder el aviso y la idempotencia evita que un reenvío duplique la factura. Publicar antes puede anunciar un pedido que luego no se guarda.',
    },
    {
      type: 'case',
      scenario: 'El servicio de catálogo llama al de precios. Precios a veces tarda 20 segundos, las peticiones se acumulan y el catálogo también deja de responder.',
      q: '¿Qué medidas aplicas en el catálogo?',
      options: [
        'Reintentos sin límite, para no perder ninguna consulta de precio',
        'Un value object para el precio, que evita esperas en las llamadas',
        'Más comandos en MediatR, para que cada llamada vaya por separado',
        'Timeout por llamada y circuit breaker que corte cuando falle mucho',
      ],
      answer: 3,
      why: 'Limitar la espera libera recursos y cortar evita insistir contra un servicio caído. Reintentar sin límite empeora la acumulación.',
    },
    {
      type: 'case',
      scenario: 'Un informe mensual tarda diez minutos. El usuario lo pide desde la web, no puede perderse tras un reinicio y quiere saber al instante cuándo está listo.',
      q: '¿Qué combinación usas?',
      options: [
        'Un trabajo persistente en Hangfire y un aviso con SignalR al terminar',
        'Generarlo dentro de la petición y mostrarlo cuando la página responda',
        'Una Task sin esperar y un navegador que recargue la página sin parar',
        'Un Decorator sobre el informe y un Singleton que guarde el resultado',
      ],
      answer: 0,
      why: 'Hangfire conserva y reintenta el trabajo; SignalR avisa sin preguntar. Conviene además guardar el estado por si el usuario no está conectado.',
    },
    {
      type: 'case',
      scenario: 'Quieres medir cuánto tarda cada cálculo de envío. Hay varias clases que cumplen IEnvio y prefieres no modificar ninguna.',
      q: '¿Qué patrón usas?',
      options: [
        'Factory, que cambie el código de cada envío al crearlo',
        'Decorator, que cumpla IEnvio y mida alrededor del envío que envuelve',
        'Adapter, que convierta IEnvio en una interfaz distinta para poder medir cada cálculo',
        'Singleton, que reemplace todos los envíos por una sola instancia',
      ],
      answer: 1,
      why: 'Decorator añade comportamiento manteniendo la interfaz, así funciona con cualquier envío sin tocarlo.',
    },
    {
      type: 'choice',
      q: '¿Qué parte de este manejador rompe la idea de proteger las reglas dentro del agregado?',
      code: raw`public async Task Handle(Cancelar comando, CancellationToken ct)
{
    var pedido = await repositorio.BuscarAsync(comando.Id, ct);
    pedido!.Estado = "Cancelado"; // Estado tiene set público
    await unidad.GuardarCambiosAsync(ct);
}`,
      options: [
        'Usar un repositorio, porque un comando solo puede usar consultas SQL',
        'Cambiar el estado desde fuera sin que el Pedido compruebe si puede',
        'Guardar después del cambio, porque se debe guardar antes de modificar',
        'Recibir un CancellationToken, porque los comandos no se pueden cancelar',
      ],
      answer: 1,
      why: 'Debe existir un método como Cancelar en la raíz, que rechace, por ejemplo, un pedido ya entregado.',
    },
    {
      type: 'choice',
      q: '¿Qué escribe este código?',
      code: raw`var avisos = new List<string>();
var a = new Pedido(1);
var b = new Pedido(1);
a.Confirmado += () => avisos.Add("correo");
b.Confirmar();
a.Confirmar();
Console.WriteLine(avisos.Count + " " + (a == b));

public class Pedido(int id)
{
    public int Id => id;
    public event Action? Confirmado;
    public void Confirmar() => Confirmado?.Invoke();
}`,
      options: ['2 True', '2 False', '1 True', '1 False'],
      answer: 3,
      why: 'Solo a tiene un observador, así que hay un aviso. Y aunque compartan Id, son dos objetos de una clase sin comparación propia.',
    },
    {
      type: 'choice',
      q: 'Un módulo de un monolito modular necesita datos de otro. ¿Qué opción mantiene mejor la frontera?',
      options: [
        'Leer y escribir directamente en las tablas internas del otro módulo',
        'Pedirlos mediante una interfaz pública que ofrece el otro módulo',
        'Copiar las clases internas del otro módulo y mantenerlas a la vez',
        'Unir los dos módulos en una sola clase para evitar las llamadas',
      ],
      answer: 1,
      why: 'Los módulos se hablan por contratos. Entrar en sus tablas o clases internas los ata y hace difícil separarlos después.',
    },
    {
      type: 'choice',
      q: 'Un comando confirma un pedido. ¿Dónde debe vivir la regla "no se confirma un pedido vacío"?',
      options: [
        'En el hub de SignalR, que avisa al navegador del resultado',
        'En el API Gateway, que revisa todas las peticiones antes de pasar',
        'En el agregado Pedido, que el manejador del comando utiliza',
        'En el consumidor del mensaje que se publica tras confirmar',
      ],
      answer: 2,
      why: 'En el agregado la regla se cumple venga de donde venga la orden. En las otras piezas sería tarde o dependería de un camino concreto.',
    },
    {
      type: 'multi',
      q: 'Marca todas las situaciones donde necesitas pensar en idempotencia.',
      options: [
        'Un consumidor de mensajes que descuenta inventario',
        'Un trabajo de Hangfire que cobra una cuota y puede reintentarse',
        'Una política de retry sobre una llamada que crea un pago',
        'La comparación de dos value objects dentro de una prueba',
        'La declaración de una interfaz en el proyecto Application',
      ],
      answers: [0, 1, 2],
      why: 'Mensajes, trabajos y reintentos pueden ejecutar dos veces algo que cambia datos. Comparar valores o declarar contratos no produce efectos.',
    },
    {
      type: 'multi',
      q: 'Marca todos los costes reales que asumes al adoptar microservicios con mensajería.',
      options: [
        'Fallos de red que hay que tratar',
        'Datos que tardan en coincidir entre servicios',
        'Imposibilidad de publicar un servicio sin los demás',
        'Más piezas que vigilar para seguir un error',
        'Obligación de usar el mismo proceso para todo',
      ],
      answers: [0, 1, 3],
      why: 'La publicación independiente es precisamente una ventaja. El precio es la red, la consistencia eventual y más vigilancia.',
    },
    {
      type: 'multi',
      q: 'Marca todas las piezas que permiten cambiar o añadir comportamiento sin modificar la clase que lo usa.',
      options: [
        'Un puerto con un adaptador distinto conectado al arrancar',
        'Un new de una clase concreta dentro del propio método',
        'Un Strategy recibido a través de su interfaz',
        'Un switch copiado en cada lugar donde hace falta',
        'Un Decorator que envuelve al objeto original',
      ],
      answers: [0, 2, 4],
      why: 'Las tres dependen de un contrato y se sustituyen desde fuera. El new y el switch copiado obligan a editar quien los usa.',
    },
    {
      type: 'truefalse',
      q: 'Poner un API Gateway delante de los servicios elimina la necesidad de timeouts entre ellos.',
      answer: false,
      reasons: [
        'El gateway prohíbe que cualquier servicio configure tiempos de espera',
        'Los timeouts solo sirven cuando los servicios comparten la base de datos',
        'Los servicios siguen llamándose por la red y esas llamadas pueden colgarse',
      ],
      reason: 2,
      why: 'El gateway organiza la entrada. La resistencia a fallos entre servicios sigue siendo tarea de cada llamada.',
    },
    {
      type: 'truefalse',
      q: 'Las reglas de un agregado pueden probarse sin broker, sin base de datos y sin servidor web.',
      answer: true,
      reasons: [
        'Las herramientas de prueba sustituyen solas cualquier dependencia del agregado',
        'El agregado es código del dominio y no depende de ninguna de esas piezas',
        'Los agregados solo tienen datos, así que no hay ningún comportamiento que probar',
      ],
      reason: 1,
      why: 'Separar el dominio de la tecnología permite crear el objeto, llamar sus métodos y revisar el resultado.',
    },
    {
      type: 'truefalse',
      q: 'Un evento de dominio y un mensaje enviado por un broker son siempre lo mismo.',
      answer: false,
      reasons: [
        'El evento de dominio se nombra en futuro y el mensaje siempre en pasado',
        'El evento expresa un hecho del negocio y puede tratarse dentro del mismo programa',
        'Un mensaje nunca puede originarse a partir de algo que ocurrió en el dominio',
      ],
      reason: 1,
      why: 'Un evento de dominio es un hecho del modelo. Puede atenderse en el mismo proceso o convertirse en un mensaje para otros servicios.',
    },
    {
      type: 'choice',
      q: '¿Cuál es el fallo de este consumidor si el broker entrega el mensaje dos veces?',
      code: raw`public async Task Consume(ConsumeContext<PagoAprobado> contexto)
{
    var cuenta = await db.Cuentas.FindAsync(contexto.Message.CuentaId);
    cuenta!.Saldo += contexto.Message.Monto;
    await db.SaveChangesAsync();
}`,
      options: [
        'La segunda entrega no hace nada, porque FindAsync recuerda el mensaje',
        'El saldo queda igual, porque SaveChanges descarta cambios repetidos',
        'La segunda entrega falla, porque un saldo solo se puede leer una vez',
        'El monto se suma dos veces, porque nada reconoce el pago ya aplicado',
      ],
      answer: 3,
      why: 'Sumar no es idempotente. Guarda el identificador del pago en la misma transacción y, si ya existe, no vuelvas a sumar.',
    },
  ],
};
