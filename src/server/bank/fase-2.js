// Banco de evaluaciones de la fase 2. Solo se usa en el servidor.
export default {
  lessons: {
    // ------------------------------------------------ 1. Pipeline y hosting
    1: {
      questions: [
        {
          type: 'choice',
          q: 'Alguien pide /hola. ¿Qué líneas aparecen en la consola?',
          code: `app.Use(async (context, next) =>
{
    Console.WriteLine("A");
    await next(context);
    Console.WriteLine("A fin");
});
app.Use(async (context, next) =>
{
    Console.WriteLine("B");
    await context.Response.WriteAsync("Cerrado");
});
app.MapGet("/hola", () =>
{
    Console.WriteLine("Endpoint");
    return "Hola";
});`,
          options: ['A, B, Endpoint, A fin', 'A, B', 'A, B, A fin', 'A, B, Endpoint'],
          answer: 2,
          why: 'B no llama a next, así que el endpoint no se ejecuta. Pero A sí había llamado a next: cuando B termina, el control vuelve a A y se escribe "A fin". Cortar el paso no salta lo pendiente de los anteriores.',
        },
        {
          type: 'case',
          scenario: 'Quieres anotar cuánto tarda cada petición de toda la aplicación, incluidas las que se rechazan por falta de permisos. Ya usas autenticación y autorización.',
          q: '¿Dónde pones la medición?',
          options: [
            'En un middleware registrado antes de la autenticación y la autorización',
            'En un middleware registrado después de la autorización, junto a los endpoints',
            'En un endpoint filter que añades a cada uno de los endpoints',
            'En un Action filter global que envuelve a todos los controllers',
          ],
          answer: 0,
          why: 'Un middleware que está antes envuelve todo lo que sigue, también los rechazos. Si va después de la autorización, o dentro de un filtro, las peticiones rechazadas nunca llegan a él.',
        },
        {
          type: 'case',
          scenario: 'Un usuario administrador envía un token válido, pero el endpoint protegido siempre lo rechaza. Tu código está así.',
          q: '¿Cuál es la causa?',
          code: `app.UseAuthorization();
app.UseAuthentication();
app.MapGet("/informes", () => "ok").RequireAuthorization();`,
          options: [
            'El endpoint debe declararse antes de los dos middleware para quedar protegido',
            'RequireAuthorization solo acepta usuarios cuando se usan controllers',
            'Falta llamar a next dentro del endpoint para que continúe la petición',
            'La autorización decide antes de que se haya averiguado quién es el usuario',
          ],
          answer: 3,
          why: 'El orden de registro es el orden de ejecución: la autorización necesita la identidad que pone la autenticación. El lugar donde declaras el MapGet no es el problema, y un endpoint no tiene next.',
        },
        {
          type: 'multi',
          q: 'Marca las tareas que encajan mejor en un filtro de endpoint que en un middleware.',
          options: [
            'Revisar el parámetro "cantidad" que solo recibe POST /pedidos',
            'Atrapar los errores de cualquier punto de la aplicación',
            'Modificar el resultado que devuelven los endpoints de un grupo concreto',
            'Obligar a todas las peticiones a usar la conexión cifrada',
            'Entregar las imágenes y hojas de estilo del sitio',
          ],
          answers: [0, 2],
          why: 'El filtro actúa sobre los endpoints que eliges y ve sus parámetros y su resultado. Los errores generales, la conexión cifrada y los archivos afectan a todo el recorrido: son trabajo de middleware.',
        },
        {
          type: 'truefalse',
          q: 'Si el endpoint lanza un error, la línea escrita después de await next en un middleware (sin try) se ejecuta igualmente.',
          answer: false,
          reasons: [
            'Cada middleware termina sus líneas antes de que empiece a ejecutarse el siguiente',
            'El error sube por la cadena y salta lo que quedaba después de await next, salvo que se atrape',
            'El código posterior a next pertenece a la respuesta, y una respuesta se envía siempre completa',
          ],
          reason: 1,
          why: 'await next puede terminar con un error. Entonces las líneas siguientes no corren. Para ejecutarlas siempre hace falta try/finally, y para convertir el error en respuesta, un manejador de excepciones colocado antes.',
        },
        {
          type: 'choice',
          q: 'El manejador de errores no atrapa un fallo que ocurre dentro de tu middleware de auditoría. ¿Por qué?',
          code: `app.UseAuditoria();                 // middleware propio
app.UseExceptionHandler("/error");
app.MapControllers();`,
          options: [
            'El manejador solo atrapa errores que nacen dentro de un controller',
            'El manejador solo protege lo que se ejecuta después de él en la cadena',
            'Un middleware propio se ejecuta fuera del pipeline principal de la aplicación',
            'El manejador debe registrarse al final, después de los endpoints',
          ],
          answer: 1,
          why: 'UseExceptionHandler envuelve a los pasos que vienen detrás. Lo que está antes queda fuera de su alcance, así que debe ir al principio. Ponerlo al final empeoraría el problema.',
        },
      ],
      exercise: {
        type: 'output',
        prompt: 'Este programa imita un pipeline con funciones. ¿Qué escribe? Escribe la salida exacta.',
        code: `Action endpoint = () => { Console.WriteLine("endpoint"); };

Action Envolver(string nombre, bool continuar, Action siguiente) => () =>
{
    Console.WriteLine(nombre + " entra");
    if (continuar) siguiente();
    Console.WriteLine(nombre + " sale");
};

var cadena = Envolver("A", true,
    Envolver("B", false,
        Envolver("C", true, endpoint)));

cadena();`,
        answer: 'A entra\nB entra\nB sale\nA sale',
        why: 'B no llama al siguiente: C y el endpoint nunca se ejecutan. B termina su propio código y el control vuelve a A, igual que en un middleware que corta el paso.',
      },
    },

    // ------------------------------------------------ 2. Inyección de dependencias
    2: {
      questions: [
        {
          type: 'choice',
          q: 'Con estos registros, una petición pide Informe, que necesita Reloj. Luego llega otra petición y hace lo mismo. ¿Cuántos objetos Reloj se crean en total?',
          code: `services.AddTransient<Reloj>();
services.AddSingleton<Informe>();   // class Informe(Reloj reloj)`,
          options: ['Dos', 'Uno', 'Ninguno: el contenedor lanza un error', 'Cuatro'],
          answer: 1,
          why: 'Informe es Singleton: se construye una sola vez y recibe un solo Reloj. Aunque Reloj sea Transient, queda atrapado dentro. Es una captive dependency que la revisión de ámbitos no detecta, porque solo vigila los Scoped.',
        },
        {
          type: 'case',
          scenario: 'Un servicio guarda en un campo el nombre del usuario actual mientras procesa su petición. Está registrado como Singleton. En las pruebas funciona, pero en producción a veces un usuario ve el nombre de otro.',
          q: '¿Qué cambio corrige la causa?',
          options: [
            'Vaciar el campo al final de cada petición y mantenerlo como Singleton',
            'Activar la validación de ámbitos en producción y mantener el registro',
            'Crear una interfaz para el servicio y registrar esa interfaz como Singleton',
            'Registrarlo como Scoped para que cada petición tenga su propio objeto',
          ],
          answer: 3,
          why: 'Un Singleton lo comparten peticiones que corren a la vez. Vaciar el campo no evita que otra petición lo cambie a mitad del trabajo. La interfaz no cambia la vida del objeto.',
        },
        {
          type: 'case',
          scenario: 'Una tarea de limpieza registrada como Singleton necesita un Repositorio registrado como Scoped. Al arrancar en tu computadora aparece "Cannot consume scoped service from singleton".',
          q: '¿Cuál es la mejor solución?',
          options: [
            'Recibir IServiceScopeFactory y abrir un ámbito en cada limpieza',
            'Cambiar el Repositorio a Singleton para que las vidas coincidan',
            'Probar en el entorno de producción, donde ese error no aparece',
            'Abrir un ámbito en el constructor y guardar el Repositorio en un campo',
          ],
          answer: 0,
          why: 'Cada limpieza obtiene un repositorio nuevo y lo libera al terminar. Hacerlo Singleton comparte una conexión entre todos. Guardarlo desde el constructor lo vuelve a atrapar. Ocultar la revisión no arregla el fallo.',
        },
        {
          type: 'multi',
          q: 'Marca las combinaciones en las que un objeto queda viviendo más de lo que pide su registro.',
          options: [
            'Un Singleton que recibe un Scoped en su constructor',
            'Un Scoped que recibe un Singleton en su constructor',
            'Un Singleton que recibe un Transient y lo guarda',
            'Un Transient que recibe un Singleton en su constructor',
            'Un Scoped que recibe otro Scoped en su constructor',
          ],
          answers: [0, 2],
          why: 'El problema aparece cuando el que guarda vive más que lo guardado. Recibir algo de vida igual o más larga es seguro.',
        },
        {
          type: 'truefalse',
          q: 'Pedir IEnviador en el constructor permite probar ServicioPedidos sin enviar correos reales.',
          answer: true,
          reasons: [
            'El contenedor detecta que es una prueba y sustituye el enviador por uno falso automáticamente',
            'La clase solo depende del contrato, así que la prueba puede entregarle otra implementación',
            'Una interfaz no ejecuta código, así que los métodos que se llaman a través de ella quedan desactivados',
          ],
          reason: 1,
          why: 'La prueba crea la clase con un enviador falso. El contenedor no adivina nada, y una interfaz sí ejecuta el código de la clase que la cumple.',
        },
        {
          type: 'choice',
          q: 'Dentro de una misma petición, el endpoint y un servicio piden Carrito. El carrito que ve el servicio está vacío aunque el endpoint ya añadió un producto. ¿Qué registro explica el fallo?',
          options: [
            'services.AddScoped<Carrito>()',
            'services.AddSingleton<Carrito>()',
            'services.AddTransient<Carrito>()',
            'services.AddScoped<ICarrito, Carrito>() pidiendo ICarrito',
          ],
          answer: 2,
          why: 'Transient entrega un objeto nuevo cada vez que se pide: hay dos carritos distintos. Scoped comparte uno dentro de la petición, y Singleton compartiría uno entre todos.',
        },
      ],
      exercise: {
        type: 'output',
        prompt: 'Este programa usa el contenedor de .NET. ¿Qué escribe? Escribe la salida exacta.',
        code: `using Microsoft.Extensions.DependencyInjection;

var services = new ServiceCollection();
services.AddSingleton<Numerador>();
services.AddScoped<Mesa>();
services.AddTransient<Ticket>();
using var contenedor = services.BuildServiceProvider();

for (var visita = 1; visita <= 2; visita++)
{
    using var scope = contenedor.CreateScope();
    var p = scope.ServiceProvider;
    var t1 = p.GetRequiredService<Ticket>();
    var t2 = p.GetRequiredService<Ticket>();
    var mesa = p.GetRequiredService<Mesa>();
    Console.WriteLine($"{t1.Numero} {t2.Numero} {mesa.Numero}");
}

class Numerador { private int _n; public int Siguiente() => ++_n; }
class Mesa(Numerador n) { public int Numero { get; } = n.Siguiente(); }
class Ticket(Numerador n) { public int Numero { get; } = n.Siguiente(); }`,
        answer: '1 2 3\n4 5 6',
        why: 'El Numerador es único y sigue contando. Cada petición de Ticket crea un objeto nuevo, y cada ámbito crea su propia Mesa la primera vez que se pide, que aquí es después de los dos tickets.',
      },
    },

    // ------------------------------------------------ 3. APIs, versiones, validación y errores
    3: {
      questions: [
        {
          type: 'choice',
          q: 'El cliente envía { "nombre": "", "precio": -5 }. ¿Qué responde la API?',
          code: `var revision = await validador.ValidateAsync(producto);
if (!revision.IsValid)
    return Results.ValidationProblem(revision.ToDictionary());
return Results.Created("/api/v1/productos/1", producto);

// Reglas
RuleFor(p => p.Nombre).NotEmpty();
RuleFor(p => p.Precio).GreaterThan(0);`,
          options: [
            'Un 400 solo con el error de Nombre, que es la primera regla',
            'Un 500, porque dos reglas fallan a la vez en la misma petición',
            'Un 400 con errores para Nombre y también para Precio',
            'Un 201 con el producto y una lista de avisos sobre los dos campos',
          ],
          answer: 2,
          why: 'El validador evalúa las reglas de todos los campos y reúne los fallos. Así el cliente corrige todo de una vez. Son datos malos del cliente, no un fallo del servidor.',
        },
        {
          type: 'case',
          scenario: 'Tu API la usa una aplicación móvil que muchas personas tardan meses en actualizar. Necesitas cambiar el nombre del campo "total" por "importeTotal" en la respuesta.',
          q: '¿Qué haces?',
          options: [
            'Publicar una v2 con el campo nuevo y mantener la v1 durante un tiempo',
            'Renombrar el campo en la v1 y avisar del cambio en las notas de la aplicación',
            'Renombrar el campo y devolver un 400 a las aplicaciones antiguas',
            'Crear una v2 y borrar la v1 el mismo día para no mantener dos',
          ],
          answer: 0,
          why: 'Renombrar un dato rompe a quien lo lee. Las aplicaciones instaladas no cambian al instante, así que la versión anterior debe seguir funcionando mientras migran.',
        },
        {
          type: 'case',
          scenario: 'La página web ya comprueba que la cantidad de un pedido sea positiva. Un día aparecen pedidos con cantidad -3 en la base de datos.',
          q: '¿Cuál es la corrección de fondo?',
          options: [
            'Reforzar la comprobación de la página para que no permita escribir el signo menos',
            'Configurar CORS para que solo tu página pueda llamar a la API',
            'Envolver el guardado en try/catch y responder 500 si algo falla',
            'Validar la cantidad en el servidor antes de guardar y responder 400',
          ],
          answer: 3,
          why: 'Cualquier programa puede llamar a la API sin pasar por tu página, y CORS solo lo respetan los navegadores. Un número negativo no produce por sí solo ningún error que un catch pueda atrapar.',
        },
        {
          type: 'multi',
          q: 'Marca lo que es correcto incluir en un ProblemDetails que recibe el cliente.',
          options: [
            'El código de estado de la respuesta',
            'El rastro completo del error en tu código',
            'Qué campo está mal y por qué',
            'La cadena de conexión que falló',
          ],
          answers: [0, 2],
          why: 'El cliente necesita saber qué pasó y qué corregir. El rastro interno y los datos de conexión ayudan a un atacante y van, como mucho, a tus registros.',
        },
        {
          type: 'truefalse',
          q: 'En .NET 8, este endpoint rechaza solo un producto sin nombre porque el campo lleva [Required].',
          code: `app.MapPost("/productos", (Producto p) => Results.Ok(p));

record Producto([property: Required] string Nombre);`,
          answer: false,
          reasons: [
            'Los atributos solo funcionan en clases, y un record no admite ninguno de ellos',
            'Las Minimal APIs de .NET 8 no validan solas: hay que llamar a un validador',
            'Required solo comprueba números, así que un texto vacío pasa la revisión',
          ],
          reason: 1,
          why: 'La validación automática por atributos viene con los controllers marcados con [ApiController]. En una Minimal API de .NET 8 el atributo no se comprueba por sí mismo.',
        },
        {
          type: 'choice',
          q: 'Un equipo mueve endpoints de Controllers a Minimal APIs y, desde entonces, entran datos vacíos. ¿Qué explica el cambio?',
          options: [
            'Las Minimal APIs se ejecutan fuera del pipeline y se saltan los middleware de la aplicación',
            'Perdieron la validación automática que daban los controllers con [ApiController]',
            'Las Minimal APIs no pueden leer datos JSON en el cuerpo de la petición',
            'Las Minimal APIs solo admiten validación cuando la API tiene una única versión',
          ],
          answer: 1,
          why: 'Las dos formas usan el mismo pipeline. Lo que cambia son las funciones incluidas: con controllers los atributos se revisan solos, y en Minimal APIs de .NET 8 la validación la escribes tú.',
        },
      ],
      exercise: {
        type: 'order',
        prompt: 'Ordena lo que ocurre cuando llega un POST con un precio no válido a la API de la lección.',
        lines: [
          'La petición llega a la dirección /api/v1/productos',
          'El texto JSON se convierte en un objeto Producto',
          'El endpoint entrega ese objeto al validador',
          'El validador informa de que la regla del precio falla',
          'El endpoint crea la respuesta ValidationProblem',
          'El cliente recibe un 400 con la lista de errores',
        ],
        why: 'No se puede validar un objeto que aún no existe, ni responder con errores antes de que el validador los encuentre.',
      },
    },

    // ------------------------------------------------ 4. Configuración
    4: {
      questions: [
        {
          type: 'choice',
          q: 'La aplicación corre en Production. ¿Qué puerto usa?',
          code: `// appsettings.json            -> "Correo": { "Puerto": 25 }
// appsettings.Production.json -> "Correo": { "Puerto": 587 }
// Variable de entorno         -> Correo__Puerto=2525
// Argumento al ejecutar       -> --Correo:Puerto=465`,
          options: ['2525', '465', '587', '25'],
          answer: 1,
          why: 'Las fuentes se leen en orden y la última gana: archivo base, archivo del entorno, variables de entorno y, por último, los argumentos.',
        },
        {
          type: 'case',
          scenario: 'Definiste Correo:Servidor como variable de entorno en un servidor Linux con el nombre CorreoServidor. La aplicación no arranca y dice que falta Servidor.',
          q: '¿Qué nombre de variable debes usar?',
          options: ['Correo_Servidor', 'Correo.Servidor', 'CORREOSERVIDOR', 'Correo__Servidor'],
          answer: 3,
          why: 'Los niveles se separan con dos guiones bajos. Un solo guion o un punto forman parte del nombre y no entran en la sección Correo.',
        },
        {
          type: 'case',
          scenario: 'Un compañero subió a Git un appsettings.json con la clave real de la base de datos. En el siguiente cambio la borró y la pasó a una variable de entorno.',
          q: '¿Qué falta hacer?',
          options: [
            'Cambiar la clave en la base de datos, porque la antigua sigue en el historial',
            'Nada: al borrarla del archivo, deja de estar disponible en el repositorio',
            'Copiarla a appsettings.Production.json para que no se use en desarrollo',
            'Convertirla en un user secret en el servidor real para que quede guardada y cifrada',
          ],
          answer: 0,
          why: 'Git conserva las versiones anteriores, así que la clave debe darse por conocida. Los user secrets son para desarrollo y no cifran nada.',
        },
        {
          type: 'multi',
          q: 'Marca todo lo que provoca que la aplicación no arranque.',
          code: `builder.Services.AddOptions<CorreoOptions>()
    .BindConfiguration("Correo")
    .ValidateDataAnnotations()
    .ValidateOnStart();
var app = builder.Build();
app.Run();

class CorreoOptions
{
    [Required] public string Servidor { get; set; } = "";
    [Range(1, 65535)] public int Puerto { get; set; }
}`,
          options: [
            'Falta el nombre Puerto en la configuración',
            'Puerto vale 70000',
            'Hay un nombre de más, "Usuario", dentro de Correo',
            'Servidor está escrito como texto vacío',
            'Puerto llega como variable de entorno con el valor 25',
          ],
          answers: [0, 1, 3],
          why: 'Sin Puerto queda 0, fuera del rango. 70000 también lo está, y un texto vacío no cumple Required. Los nombres que sobran se ignoran, y el texto "25" se convierte en número.',
        },
        {
          type: 'truefalse',
          q: 'Un Singleton que necesita ver los cambios del archivo de ajustes debe pedir IOptionsSnapshot.',
          answer: false,
          reasons: [
            'IOptionsSnapshot lee una sola vez al arrancar, así que nunca ve ningún cambio del archivo',
            'IOptionsSnapshot vive por petición; dentro de un Singleton se usa IOptionsMonitor',
            'Los archivos de ajustes no se vuelven a leer mientras la aplicación está encendida',
          ],
          reason: 1,
          why: 'IOptionsSnapshot se crea en cada petición: meterlo en un Singleton es una captive dependency. IOptionsMonitor es único y entrega el valor actual.',
        },
        {
          type: 'choice',
          q: 'En tu computadora la clave guardada con user secrets funciona. Publicas la aplicación y en el servidor la clave está vacía. ¿Por qué?',
          options: [
            'Los secretos se suben junto con el proyecto, pero en el servidor quedan cifrados',
            'En el servidor appsettings.json tiene prioridad y borra los secretos',
            'Los secretos están en tu usuario y solo se cargan en el entorno Development',
            'Falta llamar a ValidateOnStart para que el servidor cargue los secretos',
          ],
          answer: 2,
          why: 'Los user secrets no forman parte del proyecto publicado y son para desarrollo. En el servidor usa variables de entorno o una caja fuerte de claves. La validación revisa valores, no los carga.',
        },
      ],
      exercise: {
        type: 'order',
        prompt: 'Ordena estas fuentes de configuración de menor a mayor prioridad en Development.',
        lines: [
          'appsettings.json',
          'appsettings.Development.json',
          'Secretos de usuario',
          'Variables de entorno',
          'Argumentos al ejecutar el programa',
        ],
        why: 'Cada fuente tapa a las anteriores cuando repite un nombre. Lo general va primero y lo más específico de una ejecución, al final.',
      },
    },

    // ------------------------------------------------ 5. Seguridad
    5: {
      questions: [
        {
          type: 'choice',
          q: 'Un atacante sin token llama 50 veces en un minuto a /informes. Después, en el mismo minuto, llama por primera vez una administradora. ¿Qué ocurre?',
          code: `app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.MapGet("/informes", () => "Informe")
   .RequireAuthorization("SoloAdmin")
   .RequireRateLimiting("basico"); // ventana fija: 10 por minuto, compartida`,
          options: [
            'El atacante gasta el cupo y la administradora recibe 429',
            'El atacante recibe 403 y la administradora recibe 401',
            'El atacante recibe 401 y la administradora obtiene el informe',
            'El atacante recibe 429 desde la llamada 11 y ella también',
          ],
          answer: 2,
          why: 'La autorización está antes en la cadena y corta las peticiones sin token. Nunca llegan al limitador, así que no consumen el cupo compartido.',
        },
        {
          type: 'case',
          scenario: 'GET /pedidos/{id} exige un token válido. Una usuaria descubre que, cambiando el número de la dirección, ve pedidos de otras personas.',
          q: '¿Qué falta?',
          options: [
            'Comprobar en el servidor que el pedido pertenece a quien hace la petición',
            'Acortar la duración del access token para que caduque antes de que lo cambie',
            'Configurar CORS para que solo tu web pueda pedir esa dirección',
            'Cifrar el número del pedido dentro del JWT para que no pueda leerlo',
          ],
          answer: 0,
          why: 'Es control de acceso roto: saber quién es no basta, hay que revisar de quién es el dato. Ni la duración del token ni CORS impiden que un usuario autenticado pida otro número.',
        },
        {
          type: 'case',
          scenario: 'Tu web está en http://mitienda.com y la API permite con CORS el origen https://mitienda.com. El navegador bloquea las respuestas, pero una herramienta de pruebas las recibe bien.',
          q: '¿Qué explica las dos cosas?',
          options: [
            'CORS solo compara el dominio, así que el fallo está en el token de la web',
            'La herramienta de pruebas añade sola el permiso de administrador',
            'El limitador de peticiones distingue navegadores y los rechaza primero',
            'El protocolo cambia el origen, y CORS solo lo aplica el navegador',
          ],
          answer: 3,
          why: 'Un origen es protocolo, dominio y puerto: http y https son distintos. La herramienta no es un navegador y no hace caso a CORS, por eso CORS no es la protección de la API.',
        },
        {
          type: 'multi',
          q: 'Marca las decisiones seguras sobre tokens.',
          options: [
            'Access token de 15 minutos y refresh token anulable en el servidor',
            'Guardar la contraseña dentro de los claims del JWT para renovarlo',
            'Cambiar el refresh token cada vez que se usa',
            'Confiar en el rol que el cliente envía aparte, fuera del token',
            'Guardar el refresh token en una cookie HttpOnly y Secure',
          ],
          answers: [0, 2, 4],
          why: 'Vida corta, anulación, rotación y cookie protegida reducen el daño de un robo. Los claims se pueden leer, y un dato sin firma lo puede inventar cualquiera.',
        },
        {
          type: 'truefalse',
          q: 'Es seguro poner el número de tarjeta del usuario en un JWT firmado, porque nadie puede cambiarlo.',
          answer: false,
          reasons: [
            'La firma impide cambios, pero quien tenga el token puede leer sus datos',
            'La firma se puede rehacer en el navegador, así que cualquiera puede cambiar el número',
            'Un JWT solo admite el nombre y el rol, y descarta cualquier otro dato que añadas',
          ],
          reason: 0,
          why: 'Firmar no es cifrar. La firma delata modificaciones, pero no oculta nada. El cliente no puede rehacerla sin la clave del emisor.',
        },
        {
          type: 'choice',
          q: 'Un proceso nocturno, sin ninguna persona delante, debe llamar a la API de facturas. ¿Qué flujo eliges?',
          options: [
            'Authorization Code con PKCE',
            'Client Credentials',
            'OIDC para obtener un ID token del proceso',
            'Un refresh token copiado a mano de tu propia sesión',
          ],
          answer: 1,
          why: 'Entre programas se usa Client Credentials. Authorization Code necesita que alguien inicie sesión, OIDC trata de saber qué persona es, y reutilizar tu sesión mezcla identidades.',
        },
      ],
      exercise: {
        type: 'order',
        prompt: 'Ordena el inicio de sesión con Authorization Code y PKCE.',
        lines: [
          'La aplicación envía a la persona al proveedor de identidad',
          'La persona escribe su contraseña en el proveedor',
          'El proveedor devuelve a la aplicación un código de un solo uso',
          'La aplicación entrega el código junto con la prueba PKCE',
          'El proveedor comprueba la prueba y entrega los tokens',
          'La aplicación llama a la API con el access token',
        ],
        why: 'La contraseña solo la ve el proveedor. El código no sirve sin la prueba PKCE, y no hay access token con el que llamar hasta completar el canje.',
      },
    },

    // ------------------------------------------------ 6. REST
    6: {
      questions: [
        {
          type: 'choice',
          q: 'Se pide GET /productos?categoria=libros&pagina=6&tamano=10. Hay 47 libros. ¿Qué devuelve?',
          code: `if (pagina is < 1 or > 1000 || tamano is < 1 or > 50)
    return Results.Problem("Página o tamaño no válidos", statusCode: 400);
var filtrados = productos.Where(p => p.Categoria == categoria).ToList();
var datos = filtrados.OrderBy(p => p.Id).Skip((pagina - 1) * tamano).Take(tamano);
return Results.Ok(new { total = filtrados.Count, pagina, datos });`,
          options: [
            '404, porque la página 6 no existe en ese filtro',
            '200 con total 47 y la lista de datos vacía',
            '200 con total 47 y los últimos 7 libros',
            '400, porque se pide más allá del último elemento',
          ],
          answer: 1,
          why: 'La página 5 ya tiene los libros 41 a 47. La 6 salta 50 y no queda ninguno: Take devuelve una lista vacía, sin error. Los valores 6 y 10 están dentro de los límites.',
        },
        {
          type: 'case',
          scenario: 'Una aplicación envía POST /pagos. La conexión se corta antes de recibir la respuesta y la aplicación reintenta. Algunos clientes pagan dos veces.',
          q: '¿Qué solución es la correcta?',
          options: [
            'Crear una clave nueva en cada intento y guardarla junto al pago en el servidor',
            'Cambiar POST por GET, que es idempotente por definición',
            'Prohibir en la aplicación los reintentos cuando se corta la conexión',
            'Enviar una clave única por pago y que el servidor no la procese dos veces',
          ],
          answer: 3,
          why: 'El reintento debe llevar la misma clave para que el servidor reconozca el mismo pago. Una clave por intento no detecta nada. GET debe ser de solo lectura, y sin reintentos no sabes si se cobró.',
        },
        {
          type: 'case',
          scenario: 'Una lista de movimientos recibe filas nuevas al principio sin parar. Los usuarios, al pasar de página, ven movimientos repetidos.',
          q: '¿Qué cambio conviene?',
          options: [
            'Paginar por cursor, pidiendo los siguientes al último movimiento visto',
            'Aumentar el tamaño de página para que haya menos cambios de página',
            'Quitar el orden y dejar que la base de datos devuelva como quiera',
            'Seguir paginando por número y devolver 409 cuando entre una fila nueva',
          ],
          answer: 0,
          why: 'Con saltar y tomar, cada fila nueva desplaza las demás. El cursor parte de un elemento concreto. Sin orden fijo el problema empeora.',
        },
        {
          type: 'multi',
          q: 'Marca las operaciones idempotentes.',
          options: [
            'PUT /cuentas/7/correo con el nuevo correo completo',
            'POST /cuentas/7/depositos con 100',
            'DELETE /sesiones/9',
            'PATCH /cuentas/7 con la orden "suma 100 al saldo"',
            'GET /cuentas/7',
          ],
          answers: [0, 2, 4],
          why: 'Repetir esas tres deja el servidor igual que hacerlo una vez. Cada depósito o cada suma repetida vuelve a cambiar el saldo.',
        },
        {
          type: 'truefalse',
          q: 'Si el segundo DELETE de un producto responde 404, entonces DELETE no es idempotente.',
          answer: false,
          reasons: [
            'La idempotencia se refiere al estado del servidor, que no cambia al repetir',
            'Un DELETE idempotente está obligado a responder 204 siempre, así que ese 404 es un fallo',
            'La idempotencia solo se aplica a GET y PUT, y DELETE queda fuera de esa regla',
          ],
          reason: 0,
          why: 'Tras el primer borrado el producto ya no está; el segundo no cambia nada. La respuesta puede ser distinta sin romper la idempotencia.',
        },
        {
          type: 'choice',
          q: 'Alguien intenta registrar un usuario con un correo que ya existe. Los datos están bien escritos. ¿Qué respuesta es la más precisa?',
          options: [
            '200 con un campo "error": "correo repetido"',
            '401 con un ProblemDetails que pida otra identidad',
            '409 con un ProblemDetails que explique el choque',
            '500 con el mensaje de error de la base de datos',
          ],
          answer: 2,
          why: '409 indica un choque con el estado actual. Un 200 haría creer que salió bien, 401 habla de identidad de quien llama y 500 culpa al servidor, además de filtrar detalles.',
        },
      ],
      exercise: {
        type: 'output',
        prompt: 'Este programa imita reintentos de pago con clave de idempotencia. ¿Qué escribe? Escribe la salida exacta.',
        code: `var hechos = new Dictionary<string, int>();
var saldo = 100;

void Pagar(string clave, int importe)
{
    if (hechos.TryGetValue(clave, out var anterior))
    {
        Console.WriteLine($"{clave} repetida {anterior}");
        return;
    }
    saldo -= importe;
    hechos[clave] = saldo;
    Console.WriteLine($"{clave} cobrada {saldo}");
}

Pagar("a", 30);
Pagar("b", 20);
Pagar("a", 30);
Pagar("c", 10);
Console.WriteLine(saldo);`,
        answer: 'a cobrada 70\nb cobrada 50\na repetida 70\nc cobrada 40\n40',
        why: 'La clave repetida no vuelve a cobrar: devuelve el resultado guardado la primera vez (70), aunque el saldo actual ya sea otro.',
      },
    },

    // ------------------------------------------------ 7. Observabilidad
    7: {
      questions: [
        {
          type: 'choice',
          q: 'Quieres buscar todos los registros donde PedidoId sea 7. ¿Qué línea lo permite y guarda los datos correctos?',
          code: `int numero = 7;
decimal total = 90;`,
          options: [
            'logger.LogInformation($"Pedido {numero} por {total}");',
            'logger.LogInformation("Pedido {PedidoId} por {Total}", total, numero);',
            'logger.LogInformation("Pedido {PedidoId} por {Total}", numero, total);',
            'logger.LogInformation("Pedido " + numero + " por " + total);',
          ],
          answer: 2,
          why: 'Los datos se asignan a los nombres por orden. Con $ o con + solo queda texto, sin PedidoId. Invertir los argumentos guarda PedidoId=90.',
        },
        {
          type: 'case',
          scenario: 'Tu aplicación tiene un solo health check sin comprobaciones propias. La base de datos está caída, todas las peticiones fallan y el vigilante sigue viendo "Healthy".',
          q: '¿Qué mejora resuelve el problema sin provocar reinicios inútiles?',
          options: [
            'Añadir la base de datos a una revisión de disponibilidad (readiness)',
            'Añadir la base de datos a la revisión de vida (liveness) para reiniciar',
            'Bajar el nivel de log a Debug para que el vigilante note el fallo',
            'Responder siempre 500 en /health hasta revisar la base de datos a mano',
          ],
          answer: 0,
          why: 'Sin comprobaciones, el health check solo dice que la aplicación responde. Readiness deja de enviarle trabajo; reiniciar por liveness no arregla una base de datos caída.',
        },
        {
          type: 'case',
          scenario: 'Una operación tarda 3 segundos. Tienes logs de inicio y fin, y una gráfica de peticiones por segundo, pero no sabes en qué paso se va el tiempo.',
          q: '¿Qué añades?',
          options: [
            'Una métrica que cuente los errores por minuto',
            'Un health check que el vigilante consulte cada segundo',
            'Un correlation id distinto en cada línea de log',
            'Trazas, con la duración de cada paso de la petición',
          ],
          answer: 3,
          why: 'La traza muestra el recorrido y cuánto tarda cada parte. Las métricas resumen cantidades, y un identificador distinto por línea impediría unirlas.',
        },
        {
          type: 'multi',
          q: 'El middleware de la lección está activo. Marca las líneas de log que llevarán el CorrelationId.',
          code: `app.Use(async (context, next) =>
{
    logger.LogInformation("Uno");
    using (LogContext.PushProperty("CorrelationId", id))
    {
        logger.LogInformation("Dos");
        await next(context);   // el endpoint escribe "Tres"
    }
    logger.LogInformation("Cuatro");
});`,
          options: ['Uno', 'Dos', 'Tres', 'Cuatro'],
          answers: [1, 2],
          why: 'La propiedad existe solo mientras dura el bloque using. Incluye lo que ocurre dentro de next, pero no lo escrito antes ni después.',
        },
        {
          type: 'truefalse',
          q: 'Es aceptable usar tal cual, sin límites, el X-Correlation-Id que envía el cliente.',
          answer: false,
          reasons: [
            'Es un texto que controla quien llama, y conviene limitar su longitud y caracteres',
            'Las cabeceras llegan cifradas, así que el servidor no puede leerlas antes de validarlas',
            'El identificador lo debe crear siempre el navegador con un formato fijado por el estándar',
          ],
          reason: 0,
          why: 'Todo lo que envía el cliente puede ser enorme o malintencionado y acabaría en tus registros. El nombre de la cabecera es una costumbre, no un estándar obligatorio.',
        },
        {
          type: 'choice',
          q: '¿Cuál de estas líneas es un problema de seguridad?',
          options: [
            'logger.LogInformation("Pedido {PedidoId} creado", pedido.Id);',
            'logger.LogDebug("Cabecera recibida {Auth}", request.Headers.Authorization);',
            'logger.LogWarning("Intento fallido del usuario {UsuarioId}", usuario.Id);',
            'logger.LogError(ex, "Falló el pago del pedido {PedidoId}", pedido.Id);',
          ],
          answer: 1,
          why: 'La cabecera Authorization contiene el token, que sirve para suplantar al usuario. El nivel Debug no lo protege: puede activarse y guardarse igual. Los identificadores sí son apropiados.',
        },
      ],
      exercise: {
        type: 'order',
        prompt: 'Ordena lo que ocurre con el correlation id en una petición a /pedidos/7.',
        lines: [
          'El middleware toma el id de la cabecera o crea uno nuevo',
          'Abre el contexto de log con ese id',
          'Llama a next para que la petición siga',
          'El endpoint escribe "Consultando pedido 7" con el id',
          'El endpoint termina y el control vuelve al middleware',
          'Se cierra el contexto y el id deja de añadirse',
        ],
        why: 'El id debe estar en el contexto antes de llamar a next para que aparezca en los logs del endpoint, y se quita al salir del bloque using.',
      },
    },
  },

  // -------------------------------------------------- Examen de fase
  exam: [
    {
      type: 'case',
      scenario: 'En producción un error inesperado devuelve al cliente una página con el rastro del código y los nombres de tus tablas.',
      q: '¿Qué dos medidas, juntas, corrigen la causa sin perder información para investigar?',
      options: [
        'Un try/catch vacío en cada uno de los endpoints y desactivar por completo los logs de errores',
        'Un manejador de excepciones al inicio que responda ProblemDetails y registre el detalle en los logs',
        'Un filtro de CORS que oculte la respuesta y un 200 para que no se vea el fallo',
        'Un rate limiter estricto y guardar el rastro dentro del cuerpo de la respuesta',
      ],
      answer: 1,
      why: 'El cliente recibe un error estándar sin detalles internos y tú conservas el rastro en los registros. Tragar errores o responder 200 oculta los fallos.',
    },
    {
      type: 'case',
      scenario: 'Un servicio Singleton recibe un contexto de base de datos registrado como Scoped. En tu máquina falla al arrancar; alguien propone publicar igual porque en producción arranca.',
      q: '¿Qué respondes?',
      options: [
        'Es seguro, porque en producción cada petición crea de nuevo todos los Singleton',
        'Basta con registrar el contexto como Transient para que el Singleton deje de retenerlo',
        'Basta con capturar la excepción al arrancar y volver a pedir el servicio',
        'El fallo existe en producción aunque no se revise: hay que abrir un ámbito propio',
      ],
      answer: 3,
      why: 'Que la revisión no esté activa no cambia la vida de los objetos: la conexión se comparte entre peticiones. Como Transient seguiría atrapado dentro del Singleton, solo que sin aviso.',
    },
    {
      type: 'case',
      scenario: 'Tu endpoint de inicio de sesión recibe miles de contraseñas de prueba desde unas pocas direcciones IP. Los usuarios normales no deben verse afectados.',
      q: '¿Qué configuras?',
      options: [
        'Un límite por dirección IP en ese endpoint, que responda 429 al pasarse',
        'Un límite único y compartido por todos los usuarios para ese endpoint',
        'Una regla de CORS que permita ese endpoint solo desde tu propia web',
        'Un access token obligatorio para poder llamar al inicio de sesión',
      ],
      answer: 0,
      why: 'El límite por IP frena a quien abusa sin gastar el cupo de los demás. El compartido deja fuera a todos, CORS no detiene programas y nadie tiene token antes de iniciar sesión.',
    },
    {
      type: 'case',
      scenario: 'Un cliente dice que su pedido falló ayer a las 10. Hay miles de líneas de log mezcladas. La respuesta que recibió incluía la cabecera X-Correlation-Id.',
      q: '¿Cómo lo investigas?',
      options: [
        'Reinicio la aplicación y le pido al cliente que repita la compra hasta que vuelva a fallar',
        'Consulto /health para saber qué ocurrió con su pedido ayer',
        'Filtro los logs estructurados por ese id y leo la historia de esa petición',
        'Miro la métrica de peticiones por segundo y busco el pico más alto',
      ],
      answer: 2,
      why: 'El id une todos los registros de una petición. El health check solo habla del presente y una métrica agregada no identifica a un cliente.',
    },
    {
      type: 'case',
      scenario: 'La clave para firmar tokens debe cambiar entre tu computadora y el servidor. No puede aparecer en el repositorio.',
      q: '¿Cómo la entregas?',
      options: [
        'appsettings.Production.json en el repositorio y user secrets en el servidor',
        'Un claim dentro del JWT, para que cada petición traiga su propia clave',
        'User secrets en desarrollo y variable de entorno o caja fuerte en el servidor',
        'Una constante en el código, con un valor distinto en cada rama de Git',
      ],
      answer: 2,
      why: 'El secreto queda fuera del repositorio en los dos lugares. Los archivos y el código se comparten, y quien envía el token nunca debe aportar la clave que lo comprueba.',
    },
    {
      type: 'choice',
      q: 'Un usuario autenticado sin rol admin envía datos inválidos a este endpoint. ¿Qué recibe?',
      code: `app.MapPost("/productos", async (Producto p, IValidator<Producto> v) =>
{
    var r = await v.ValidateAsync(p);
    return r.IsValid ? Results.Ok() : Results.ValidationProblem(r.ToDictionary());
}).RequireAuthorization("SoloAdmin");`,
      options: ['403', '400', '401', '200'],
      answer: 0,
      why: 'La autorización ocurre antes de ejecutar el endpoint, y la validación está dentro de él. Ya se sabe quién es, por eso no es 401.',
    },
    {
      type: 'choice',
      q: 'Este filtro está en un endpoint. Llega cantidad = 0. ¿Qué se escribe en la consola?',
      code: `app.MapGet("/comprar", (int cantidad) =>
{
    Console.WriteLine("endpoint");
    return "ok";
})
.AddEndpointFilter(async (ctx, next) =>
{
    Console.WriteLine("antes");
    if (ctx.GetArgument<int>(0) <= 0) return Results.BadRequest();
    var r = await next(ctx);
    Console.WriteLine("después");
    return r;
});`,
      options: ['antes, endpoint, después', 'antes, después', 'antes, endpoint', 'antes'],
      answer: 3,
      why: 'El filtro devuelve 400 sin llamar a next: ni el endpoint ni las líneas posteriores a next se ejecutan.',
    },
    {
      type: 'choice',
      q: 'La aplicación móvil antigua usa /api/v1/clientes. Cuál de estos cambios obliga a crear una v2?',
      options: [
        'Hacer más rápida la consulta a la base de datos',
        'Quitar el campo "telefono" de la respuesta',
        'Cambiar el texto de una línea de log',
        'Añadir un health check en otra dirección',
      ],
      answer: 1,
      why: 'Solo rompe a los clientes lo que cambia el contrato que ya usan. Las mejoras internas no se notan desde fuera.',
    },
    {
      type: 'multi',
      q: 'Marca las parejas correctas de situación y código de estado.',
      options: [
        'Token caducado: 401',
        'Precio negativo en los datos: 400',
        'Usuario conectado sin permiso: 401',
        'Límite de peticiones superado: 429',
        'La base de datos no responde: 404',
      ],
      answers: [0, 1, 3],
      why: 'Un token caducado ya no demuestra quién eres. Conectado sin permiso es 403, y un fallo del servidor pertenece a la familia 500, no a 404.',
    },
    {
      type: 'multi',
      q: 'Vas a publicar una API. Marca los ajustes que son un riesgo.',
      options: [
        'Mostrar errores detallados también en Production',
        'Permitir con CORS cualquier origen en una API con sesiones de usuario',
        'Fijar un tamaño máximo de página',
        'Registrar en los logs los tokens recibidos',
        'Guardar el refresh token en el servidor para poder anularlo',
      ],
      answers: [0, 1, 3],
      why: 'Los detalles internos, los orígenes sin restricción y los tokens en los registros abren puertas. Limitar la página y poder anular tokens protegen.',
    },
    {
      type: 'truefalse',
      q: 'Con CORS bien configurado ya no hace falta validar los datos en el servidor.',
      answer: false,
      reasons: [
        'CORS solo restringe a los navegadores y no revisa el contenido de los datos',
        'CORS valida los datos, pero únicamente cuando la petición usa el verbo GET',
        'CORS y la validación hacen lo mismo, y tener los dos produce errores duplicados',
      ],
      reason: 0,
      why: 'CORS decide qué orígenes pueden leer respuestas desde un navegador. Los datos los revisa tu validación, venga la petición de donde venga.',
    },
    {
      type: 'truefalse',
      q: 'Una variable de entorno puede corregir un valor de appsettings.json sin modificar ni volver a compilar el programa.',
      answer: true,
      reasons: [
        'Las variables de entorno se leen después de los archivos y ganan; basta reiniciar',
        'El programa vigila las variables y las aplica al momento sin ningún reinicio',
        'La variable reescribe el contenido del archivo appsettings.json al arrancar',
      ],
      reason: 0,
      why: 'La fuente posterior tapa a la anterior sin tocar archivos. Las variables se leen al arrancar, por lo que hay que reiniciar.',
    },
    {
      type: 'truefalse',
      q: 'Repetir GET /productos?pagina=2 puede devolver datos distintos y GET sigue siendo idempotente.',
      answer: true,
      reasons: [
        'La petición no cambia el estado del servidor; otros pueden haberlo cambiado entre tanto',
        'La idempotencia exige que no cambien los datos, pero GET es la única excepción permitida',
        'Cada página se calcula al azar, así que la idempotencia se refiere solo al código 200',
      ],
      reason: 0,
      why: 'Idempotente significa que repetir la operación no añade efectos en el servidor. No promete que la respuesta sea siempre la misma.',
    },
    {
      type: 'choice',
      q: 'En Production cambias Tienda:Iva en appsettings.json sin reiniciar. El servicio sigue usando el valor viejo. ¿Qué lo explica?',
      code: `builder.Services.Configure<TiendaOptions>(
    builder.Configuration.GetSection("Tienda"));
builder.Services.AddSingleton<Calculadora>();

class Calculadora(IOptions<TiendaOptions> opciones)
{
    public decimal Iva => opciones.Value.Iva;
}`,
      options: [
        'Los Singleton no pueden recibir ajustes',
        'IOptions lee el valor una vez y no lo actualiza',
        'Los archivos nunca se recargan en Production',
        'Configure solo funciona con variables de entorno',
      ],
      answer: 1,
      why: 'El archivo sí se recarga, pero IOptions no vuelve a leerlo. En un Singleton que deba ver cambios se usa IOptionsMonitor.',
    },
    {
      type: 'case',
      scenario: 'Debes crear una API interna pequeña con tres endpoints. Tu equipo usa controllers en sus otros veinte proyectos y aprovecha la validación por atributos.',
      q: '¿Qué eliges y por qué?',
      options: [
        'Minimal APIs, porque son las únicas que admiten versiones de una API',
        'Minimal APIs, porque los controllers no pasan por los middleware de la aplicación',
        'Controllers, porque las Minimal APIs no sirven para aplicaciones reales',
        'Controllers, por seguir lo que el equipo conoce y necesitar sus funciones',
      ],
      answer: 3,
      why: 'Las dos formas son válidas. Aquí pesan la costumbre del equipo y la validación incluida. Las otras razones son falsas: ambas admiten versiones y usan el mismo pipeline.',
    },
    {
      type: 'choice',
      q: 'Una petición a /pagos tarda 2 s. La traza muestra: API 2000 ms, validar 15 ms, base de datos 1900 ms. ¿Qué haces primero?',
      options: [
        'Revisar la consulta a la base de datos',
        'Cambiar el validador por atributos',
        'Mover el endpoint de pagos a un controller',
        'Acortar la duración del access token',
      ],
      answer: 0,
      why: 'La traza señala dónde se gasta el tiempo. Optimizar lo que ocupa 15 ms casi no cambiaría el total.',
    },
  ],
};
