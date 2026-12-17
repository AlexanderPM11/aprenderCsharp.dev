// Banco de evaluaciones de la fase 1. Solo se usa en el servidor.
const cs = String.raw;

export default {
  lessons: {
    // Lección 1: valor y referencia, struct/class/record, null y pattern matching
    1: {
      questions: [
        {
          type: 'choice',
          q: '¿Qué número escribe este programa?',
          code: cs`var a = new Caja();
a.Punto.X = 1;

var b = a;
b.Punto.X = 5;

var p = a.Punto;
p.X = 9;

Console.WriteLine(a.Punto.X);

struct Punto { public int X; }
class Caja { public Punto Punto; }`,
          options: ['1', '9', '5', 'No compila'],
          answer: 2,
          why: 'Caja es una class: a y b son el mismo objeto, así que cambiar desde b se ve desde a. En cambio Punto es un struct: al escribir var p = a.Punto se hace una copia, y cambiar p no toca el original.',
        },
        {
          type: 'choice',
          q: '¿Qué escribe este programa?',
          code: cs`var a = new Pedido("Ana", new List<string> { "pan" });
var b = a with { };

b.Productos.Add("leche");

Console.WriteLine(a.Productos.Count);
Console.WriteLine(a == b);

record Pedido(string Cliente, List<string> Productos);`,
          options: ['1 y luego True', '2 y luego True', '1 y luego False', '2 y luego False'],
          answer: 1,
          why: 'with copia el record, pero la lista es un tipo por referencia: se copia la dirección, no la lista. Las dos copias comparten los productos, por eso hay 2. Y como sus datos son los mismos (mismo texto y misma lista), == da True.',
        },
        {
          type: 'case',
          scenario: 'Tu programa tiene activados los avisos de null y compila sin ninguno. Lee los datos de clientes desde un archivo que envía otra empresa. Un día falla con NullReferenceException al usar el nombre de un cliente.',
          q: '¿Qué harías?',
          options: [
            'Añadir el signo ! al usar el nombre, para asegurar que tiene un valor',
            'Cambiar la class Cliente por un struct, para que el nombre no pueda ser null',
            'Desactivar los avisos de null, porque no sirvieron para evitar el fallo',
            'Comprobar el nombre al leerlo del archivo y decidir qué hacer si falta',
          ],
          answer: 3,
          why: 'Los avisos de null revisan tu código antes de ejecutarlo, no los datos que llegan de fuera. Hay que comprobarlos al entrar. El signo ! solo calla el aviso, y un struct puede contener textos en null igualmente.',
        },
        {
          type: 'case',
          scenario: 'Un formulario entrega la edad como texto. Un compañero escribió este código y esperaba ver «Adulto», pero sale «Otro dato».',
          q: '¿Por qué ocurre?',
          code: cs`object edad = "30";

if (edad is int n && n >= 18)
{
    Console.WriteLine("Adulto");
}
else if (edad is not null)
{
    Console.WriteLine("Otro dato");
}`,
          options: [
            'El dato es un texto, y is int revisa el tipo sin convertirlo',
            'El operador && solo revisa la segunda condición si la primera es falsa',
            'El patrón is not null se evalúa antes que el patrón is int',
            'La variable n vale 0 porque nunca se le asignó el número 30',
          ],
          answer: 0,
          why: 'El pattern matching pregunta qué forma tiene el dato que ya existe. "30" es un string, no un int, así que el primer patrón no encaja. Para obtener un número habría que convertir el texto antes.',
        },
        {
          type: 'multi',
          q: 'Con los tipos de este código, marca todas las expresiones que dan True.',
          code: cs`record R(int N);
class C { public int N; }
struct S { public int N; }`,
          options: [
            'new R(1) == new R(1)',
            'new C { N = 1 } == new C { N = 1 }',
            'new S { N = 1 }.Equals(new S { N = 1 })',
            'new C { N = 1 }.N == new C { N = 1 }.N',
            'new R(1) == new R(2)',
          ],
          answers: [0, 2, 3],
          why: 'El record compara por contenido. El Equals de un struct también compara el contenido. Dos objetos class creados por separado son distintos con ==, aunque guarden lo mismo. Pero si comparas sus números, comparas dos int iguales.',
        },
        {
          type: 'truefalse',
          q: 'Declarar una variable como string (sin ?) garantiza que nunca contendrá null mientras el programa se ejecuta.',
          answer: false,
          reasons: [
            'El compilador rechaza cualquier programa en el que un null pueda llegar a esa variable',
            'La declaración produce avisos al escribir el código, pero no vigila los valores en ejecución',
            'string es un tipo por valor, así que siempre se copia un texto y nunca una ausencia',
          ],
          reason: 1,
          why: 'Las nullable reference types son una ayuda del compilador: avisan, no bloquean. Un dato externo o un ! mal puesto pueden dejar un null en una variable string. Además, string es un tipo por referencia.',
        },
      ],
      exercise: {
        type: 'output',
        prompt: '¿Qué escribe este programa? Escribe la salida exacta.',
        code: cs`var a = new Contador { Valor = 1 };
var b = new Marca { Valor = 1 };

var a2 = a;
var b2 = b;
a2.Valor += 5;      // += suma al valor que ya había
b2.Valor += 3;

foreach (var n in new[] { a.Valor, b.Valor, b2.Valor })
{
    string texto = n switch { < 3 => "bajo", < 6 => "medio", _ => "alto" };
    Console.WriteLine($"{n} {texto}");
}

class Contador { public int Valor; }
struct Marca { public int Valor; }`,
        answer: '6 alto\n1 bajo\n4 medio',
        why: 'Contador es una class: a2 es el mismo objeto que a, así que a.Valor pasa a 6. Marca es un struct: b2 es una copia, por eso b sigue en 1 y b2 llega a 4. El switch toma el primer caso que encaja.',
      },
    },

    // Lección 2: encapsulamiento, herencia, composición, polimorfismo, abstractas e interfaces
    2: {
      questions: [
        {
          type: 'choice',
          q: '¿Qué escribe este programa?',
          code: cs`Empleado persona = new Gerente();
Console.WriteLine(persona.Informe());

class Empleado
{
    public virtual int Bono() => 10;
    public string Informe() => $"Bono: {Bono()}";
}

class Gerente : Empleado
{
    public override int Bono() => 50;
}`,
          options: ['Bono: 10', 'Bono: 60', 'Bono: 50', 'No compila'],
          answer: 2,
          why: 'Aunque la variable es de tipo Empleado, el objeto es un Gerente. Al llamar a Bono(), incluso desde un método escrito en el padre, se ejecuta la versión del hijo. Eso es polimorfismo.',
        },
        {
          type: 'choice',
          q: 'Se quería que el historial solo cambiara al depositar. ¿Qué escribe el programa?',
          code: cs`var c = new Cuenta();
c.Depositar(100);
c.Historial.Clear();    // Clear vacía una lista
Console.WriteLine($"{c.Saldo} {c.Historial.Count}");

class Cuenta
{
    public int Saldo { get; private set; }
    public List<int> Historial { get; } = [];

    public void Depositar(int monto)
    {
        Saldo += monto;
        Historial.Add(monto);
    }
}`,
          options: ['100 0', '100 1', '0 0', 'No compila'],
          answer: 0,
          why: 'No tener set impide cambiar la lista por otra, pero no impide modificar su contenido. El historial queda vacío y el saldo sigue en 100. Para proteger de verdad, la lista debe ser privada y ofrecer solo lectura.',
        },
        {
          type: 'case',
          scenario: 'Para ahorrar código, una cola de impresión se creó heredando de List. Ahora otras partes del programa insertan documentos al principio y se saltan el orden de llegada.',
          q: '¿Qué cambio resuelve el problema de raíz?',
          options: [
            'Pedir al equipo que use únicamente el método Add y documentarlo',
            'Guardar una lista privada dentro de la clase y ofrecer solo las acciones permitidas',
            'Convertir la clase en abstracta y heredar de ella para cada impresora',
            'Añadir una interfaz a la clase, manteniendo la herencia de List',
          ],
          answer: 1,
          why: 'Una cola de impresión no es una lista cualquiera: tiene una lista. Con composición decides qué se puede hacer. Mientras herede de List, todos sus métodos siguen disponibles, con interfaz o sin ella.',
        },
        {
          type: 'case',
          scenario: 'Tienes pagos con tarjeta, en efectivo y por transferencia. Todos guardan el monto y la fecha, y generan el recibo igual. Cada uno calcula su comisión de forma distinta, y ningún pago debe existir sin esa regla.',
          q: '¿Qué diseño elegirías?',
          options: [
            'Una interfaz que declare el monto, la fecha, el recibo y la comisión',
            'Una sola clase Pago con un texto que indique el tipo y varias condiciones',
            'Una clase PagoTarjeta y hacer que los otros dos pagos hereden de ella',
            'Una clase abstracta Pago con lo común y la comisión como método abstracto',
          ],
          answer: 3,
          why: 'Son de la misma familia y comparten datos y código: la clase abstracta los reúne y obliga a cada hijo a definir la comisión. La interfaz obligaría a repetir el recibo, y el efectivo no es un tipo de pago con tarjeta.',
        },
        {
          type: 'multi',
          q: 'Marca todo lo que C# permite hacer.',
          options: [
            'Que una clase cumpla dos interfaces a la vez',
            'Crear un objeto con new a partir de una clase abstracta',
            'Que una clase abstracta tenga métodos con código ya escrito',
            'Que una clase herede de dos clases a la vez',
            'Que una variable de tipo interfaz guarde un objeto que la cumple',
          ],
          answers: [0, 2, 4],
          why: 'Se pueden cumplir muchas interfaces, pero solo se hereda de una clase. Una clase abstracta puede traer código, pero está incompleta y no se crea directamente. Una variable de interfaz admite cualquier objeto que cumpla el contrato.',
        },
        {
          type: 'truefalse',
          q: 'Con herencia, cambiar el código de la clase padre puede romper una clase hija que no modificaste.',
          answer: true,
          reasons: [
            'La hija reutiliza el comportamiento del padre, así que depende de cómo está hecho',
            'C# copia el código del padre dentro de la hija la primera vez y no lo actualiza',
            'Las clases hijas pierden sus métodos override cada vez que el padre cambia',
          ],
          reason: 0,
          why: 'La hija se apoya en lo que hace el padre. Esa es la ventaja de la herencia y también su riesgo. Por eso conviene usar composición cuando la relación «es un» no es clara.',
        },
      ],
      exercise: {
        type: 'output',
        prompt: '¿Qué escribe este programa? Escribe la salida exacta.',
        code: cs`Figura[] figuras = [new Circulo(), new Cuadrado(), new Figura()];

foreach (var f in figuras) Console.WriteLine(f.Describir());

class Figura
{
    public virtual string Nombre() => "figura";
    public virtual int Lados() => 0;
    public string Describir() => $"{Nombre()} {Lados()}";
}

class Cuadrado : Figura
{
    public override string Nombre() => "cuadrado";
    public override int Lados() => 4;
}

class Circulo : Figura
{
    public override string Nombre() => "circulo";
}`,
        answer: 'circulo 0\ncuadrado 4\nfigura 0',
        why: 'Cada objeto usa sus propios métodos override. Circulo solo reemplaza Nombre, así que conserva los lados del padre. El orden de salida es el orden del arreglo.',
      },
    },

    // Lección 3: SOLID y cuándo romperlo
    3: {
      questions: [
        {
          type: 'case',
          scenario: 'La clase Nomina calcula sueldos, crea el PDF y lo envía por correo. Al cambiar el diseño del PDF, alguien rompió sin querer el cálculo de los sueldos.',
          q: '¿Qué cambio ataca la causa?',
          options: [
            'Añadir comentarios que marquen dónde empieza cada una de las tres tareas',
            'Crear una clase hija de Nomina para cada diseño de PDF que se necesite',
            'Separar el cálculo, el PDF y el envío en clases distintas',
            'Crear una interfaz INomina con los tres métodos que tiene la clase',
          ],
          answer: 2,
          why: 'La clase tiene tres motivos para cambiar, y eso rompe la responsabilidad única (S). Al separarlos, tocar el PDF no toca el cálculo. Una interfaz con los tres métodos deja todo junto como estaba.',
        },
        {
          type: 'case',
          scenario: 'Un método calcula el envío con un switch por cada empresa de mensajería. Cada mes se suma una empresa nueva y, al editar el método, a veces se rompen las que ya funcionaban.',
          q: '¿Qué harías?',
          options: [
            'Definir un contrato de envío y crear una clase nueva por cada empresa',
            'Mantener el switch y revisar a mano todas las empresas cada mes',
            'Copiar el método completo cada vez que aparezca una empresa nueva',
            'Heredar cada empresa de la anterior para aprovechar su cálculo',
          ],
          answer: 0,
          why: 'Es el principio abierto/cerrado (O): añadir sin modificar lo que ya funciona. Aquí los cambios son frecuentes y ya causan fallos, así que la clase extra compensa. Si la lista nunca cambiara, el switch bastaría.',
        },
        {
          type: 'choice',
          q: 'Este código falla en la segunda cuenta. ¿Cuál es el problema de diseño?',
          code: cs`Cuenta[] cuentas = [new Cuenta(), new PlazoFijo()];
foreach (var c in cuentas) c.Retirar(10);

class Cuenta
{
    public virtual void Retirar(int monto) => Console.WriteLine("Retirado");
}

class PlazoFijo : Cuenta
{
    public override void Retirar(int monto) =>
        throw new NotSupportedException("No se puede retirar");
}`,
          options: [
            'Cuenta debería ser un record para que se compare por su contenido',
            'PlazoFijo hereda una promesa, poder retirar, que no puede cumplir',
            'El bucle debería preguntar el tipo de cada cuenta antes de retirar',
            'PlazoFijo necesita una segunda clase padre que permita los retiros',
          ],
          answer: 1,
          why: 'Rompe la sustitución de Liskov (L): donde funciona el padre debe funcionar el hijo. La solución es que solo las cuentas que permiten retiro lo prometan. Preguntar el tipo en el bucle esconde el fallo y obliga a editarlo con cada cuenta nueva.',
        },
        {
          type: 'choice',
          q: 'Quieres probar Facturacion sin una base de datos real. ¿Qué cambio lo permite?',
          code: cs`class SqlRepositorio
{
    public void Guardar(int total) { /* escribe en la base de datos */ }
}

class Facturacion
{
    private readonly SqlRepositorio repo = new();

    public void Facturar(int total) => repo.Guardar(total);
}`,
          options: [
            'Hacer que Facturacion herede de SqlRepositorio para usar Guardar',
            'Crear una interfaz IRepositorio y seguir escribiendo new SqlRepositorio dentro',
            'Cambiar private por public en el campo repo para usarlo desde fuera',
            'Recibir una interfaz IRepositorio al crear Facturacion',
          ],
          answer: 3,
          why: 'La regla debe depender de un contrato (D) y recibirlo desde fuera. Así en una prueba le das un repositorio en memoria. Si la clase sigue creando SqlRepositorio con new, la interfaz no cambia nada.',
        },
        {
          type: 'multi',
          q: 'Marca todos los diseños que rompen algún principio SOLID.',
          options: [
            'Un robot debe implementar Comer() porque la interfaz ITrabajador lo exige',
            'Un pedido recibe un IAviso y no sabe si el aviso es por correo o por SMS',
            'Una clase dibuja la pantalla, calcula impuestos y guarda en la base de datos',
            'Se añade un descuento creando otra clase que cumple IDescuento',
            'Una clase hija ignora en silencio un Guardar() que el padre sí cumple',
          ],
          answers: [0, 2, 4],
          why: 'El robot sufre una interfaz demasiado grande (I). La clase que hace de todo rompe la S. La hija que no guarda defrauda lo que promete el padre (L), aunque no lance un error. Los otros dos casos siguen D y O.',
        },
        {
          type: 'truefalse',
          q: 'En un programa pequeño que vas a ejecutar una sola vez, saltarte la separación en muchas clases puede ser la mejor decisión.',
          answer: true,
          reasons: [
            'Los principios solo funcionan cuando el programa usa una base de datos',
            'Si no habrá cambios futuros, la complicación extra cuesta más de lo que aporta',
            'El compilador de C# aplica SOLID automáticamente en los programas pequeños',
          ],
          reason: 1,
          why: 'SOLID sirve para que cambiar el código sea seguro. Sin cambios a la vista, más archivos solo hacen más difícil leerlo. Son guías, no reglas del lenguaje.',
        },
      ],
      exercise: {
        type: 'output',
        prompt: '¿Qué escribe este programa? Escribe la salida exacta.',
        code: cs`IRegla[] reglas = [new Resta20(), new Mitad()];
int precio = 120;

foreach (var regla in reglas)
{
    precio = regla.Aplicar(precio);
    Console.WriteLine(precio);
}

var caja = new Caja(new Resta20());
Console.WriteLine(caja.Cobrar(precio));
Console.WriteLine(precio);

interface IRegla { int Aplicar(int valor); }
class Resta20 : IRegla { public int Aplicar(int valor) => valor - 20; }
class Mitad : IRegla { public int Aplicar(int valor) => valor / 2; }
class Caja(IRegla regla) { public int Cobrar(int valor) => regla.Aplicar(valor); }`,
        answer: '100\n50\n30\n50',
        why: 'El bucle cambia precio: primero 100 y luego 50. Cobrar devuelve 30, pero no guarda ese resultado en precio, que sigue en 50. Caja usa cualquier regla que reciba sin conocerla.',
      },
    },

    // Lección 4: colecciones, complejidad y LINQ
    4: {
      questions: [
        {
          type: 'choice',
          q: '¿Qué número escribe este programa?',
          code: cs`var numeros = new List<int> { 1, 2, 3 };
int limite = 1;

var mayores = numeros.Where(n => n > limite);

limite = 2;
numeros.Add(4);

Console.WriteLine(mayores.Count());`,
          options: ['3', '1', '2', '4'],
          answer: 2,
          why: 'La consulta se ejecuta al llamar a Count(), no al escribir Where. En ese momento limite vale 2 y la lista tiene 1, 2, 3 y 4: solo 3 y 4 son mayores. Quien responde 3 supone que se filtró al escribir la línea.',
        },
        {
          type: 'choice',
          q: '¿Cuántos asteriscos escribe este programa?',
          code: cs`var datos = new[] { 1, 2, 3 };

var consulta = datos.Where(n =>
{
    Console.Write("*");     // se escribe cada vez que se revisa un número
    return n > 0;
});

int total = consulta.Count();
var lista = consulta.ToList();`,
          options: ['3', '6', '0', '9'],
          answer: 1,
          why: 'Count() recorre la consulta y revisa los tres números. ToList() la vuelve a ejecutar desde el principio y los revisa otra vez. Por eso conviene guardar el resultado una sola vez si se va a usar varias.',
        },
        {
          type: 'case',
          scenario: 'Un proceso nocturno revisa 100 000 pedidos. Por cada uno pregunta si el cliente está en una List de 50 000 clientes bloqueados. Tarda horas.',
          q: '¿Qué cambio mejora más el tiempo?',
          options: [
            'Guardar los bloqueados en un HashSet antes de empezar a revisar',
            'Ordenar la List de bloqueados cada vez que se revisa un pedido',
            'Usar Where sobre la List en lugar de Contains para cada pedido',
            'Recorrer la List desde el final en lugar de hacerlo desde el principio',
          ],
          answer: 0,
          why: 'Contains en una List revisa uno por uno, O(n), y se repite 100 000 veces. En un HashSet cada consulta es O(1) en promedio. Where también recorre toda la lista.',
        },
        {
          type: 'case',
          scenario: 'Una pantalla muestra los 20 pedidos de hoy. La base de datos tiene 2 millones de pedidos. La pantalla tarda mucho y el programa consume muchísima memoria.',
          q: '¿Cuál es la causa y el arreglo?',
          code: cs`// db.Pedidos es un IQueryable<Pedido> conectado a la base de datos
IEnumerable<Pedido> pedidos = db.Pedidos;

var deHoy = pedidos.Where(p => p.Fecha == hoy).ToList();`,
          options: [
            'ToList ejecuta la consulta: hay que quitarlo y todo irá más rápido',
            'Where es lento: hay que reemplazarlo por un foreach con una condición',
            'Falta un HashSet: hay que copiar antes los 2 millones de pedidos en él',
            'Al tratarlo como IEnumerable se filtra en memoria: hay que mantener IQueryable',
          ],
          answer: 3,
          why: 'Con IEnumerable llegan todas las filas y filtra tu programa. Con IQueryable el filtro viaja a la base de datos y solo llegan las 20 filas. Quitar ToList o usar foreach no evita traer los 2 millones.',
        },
        {
          type: 'multi',
          q: 'Marca todas las operaciones que cuestan O(1), al menos en promedio.',
          options: [
            'Leer lista[500] en una List',
            'Buscar una clave con ContainsKey en un Dictionary',
            'Preguntar con Contains si un valor está en una List',
            'Añadir un elemento a un HashSet',
            'Insertar un elemento al principio de una List',
          ],
          answers: [0, 1, 3],
          why: 'La posición en una List y las claves de Dictionary o HashSet se localizan directamente. Contains en una List revisa uno por uno, y al insertar al principio hay que mover todos los demás.',
        },
        {
          type: 'truefalse',
          q: 'Recorrer dos veces la misma variable de consulta LINQ puede dar resultados distintos, aunque no vuelvas a asignar la variable.',
          answer: true,
          reasons: [
            'LINQ devuelve los resultados en un orden al azar en cada recorrido',
            'La variable guarda la receta, que se ejecuta otra vez sobre los datos actuales',
            'El primer recorrido borra los elementos de la colección original',
          ],
          reason: 1,
          why: 'Por la ejecución diferida, cada recorrido vuelve a ejecutar la consulta. Si la colección cambió entre uno y otro, el resultado cambia. ToList() crea una foto fija.',
        },
      ],
      exercise: {
        type: 'output',
        prompt: '¿Qué escribe este programa? Escribe la salida exacta (True y False se escriben así).',
        code: cs`var nombres = new List<string> { "Ana", "Beto", "Carla" };

var cortos = nombres.Where(n => n.Length <= 4);
var copia = cortos.ToList();
nombres.Add("Dani");

Console.WriteLine(cortos.Count());
Console.WriteLine(copia.Count);

var unicos = new HashSet<string>(nombres);
Console.WriteLine(unicos.Add("Ana"));
Console.WriteLine(unicos.Count);`,
        answer: '3\n2\nFalse\n4',
        why: 'cortos se ejecuta al contar y ya incluye a Dani: 3. copia se hizo antes: 2. Ana ya estaba en el HashSet, así que Add devuelve False, y quedan 4 nombres distintos.',
      },
    },

    // Lección 5: delegados, eventos, lambdas y genéricos con restricciones
    5: {
      questions: [
        {
          type: 'choice',
          q: '¿Cuántas veces se escribe «Riiing»?',
          code: cs`var timbre = new Timbre();
void Avisar() => Console.WriteLine("Riiing");

timbre.Sonó += Avisar;
timbre.Sonó += Avisar;
timbre.Sonó -= Avisar;
timbre.Tocar();

class Timbre
{
    public event Action? Sonó;
    public void Tocar() => Sonó?.Invoke();
}`,
          options: ['Ninguna', 'Dos veces', 'Una vez', 'Tres veces'],
          answer: 2,
          why: 'Cada += agrega una suscripción, aunque sea del mismo método. -= quita solo una. Queda una suscripción, así que el aviso llega una vez.',
        },
        {
          type: 'choice',
          q: '¿Qué tipo debe ir en el lugar de ??? para que el código compile y funcione?',
          code: cs`bool Comprobar(int edad, string pais, ??? regla) => regla(edad, pais);

Console.WriteLine(Comprobar(20, "DO", (e, p) => e >= 18 && p == "DO"));`,
          options: ['Func<bool, int, string>', 'Func<int, string, bool>', 'Action<int, string, bool>', 'Func<int, bool>'],
          answer: 1,
          why: 'La regla recibe un int y un string y devuelve un bool. En Func el resultado va al final. Action no devuelve nada, así que no sirve para responder sí o no.',
        },
        {
          type: 'case',
          scenario: 'Una clase Tienda expone public Action<int>? Vendido como propiedad normal. Contabilidad e inventario se suscriben. Un módulo nuevo escribió tienda.Vendido = Imprimir y los otros dos dejaron de recibir avisos.',
          q: '¿Cómo evitas que vuelva a pasar?',
          options: [
            'Declarar Vendido con la palabra event, para permitir solo += y -= desde fuera',
            'Cambiar Action<int> por Func<int, int> y revisar lo que devuelve',
            'Suscribir el módulo nuevo antes que contabilidad e inventario',
            'Hacer que Vendido sea privada y que cada módulo cree su propia Tienda',
          ],
          answer: 0,
          why: 'El signo = reemplaza todo lo que había. event protege el delegado: desde fuera ya no se puede reemplazar ni disparar, y ese error ni siquiera compila.',
        },
        {
          type: 'case',
          scenario: 'Cada vez que se abre una pantalla, esta se suscribe a un evento de un servicio que vive todo el tiempo. Tras cientos de aperturas, la memoria no para de crecer y cada aviso llega a pantallas ya cerradas.',
          q: '¿Qué harías?',
          options: [
            'Llamar a GC.Collect() cada vez que se cierre una de las pantallas',
            'Crear un servicio nuevo en cada pantalla y conservar también los anteriores',
            'Usar Func en lugar de Action para que las pantallas devuelvan un valor',
            'Darse de baja del evento con -= al cerrar cada pantalla',
          ],
          answer: 3,
          why: 'El servicio guarda una referencia a cada suscriptor, así que el recolector no puede liberar las pantallas. Forzar la limpieza no sirve mientras la referencia exista. Darse de baja la elimina.',
        },
        {
          type: 'multi',
          q: 'Marca todas las llamadas que compilan.',
          code: cs`void Registrar<T>(T dato) where T : class => Console.WriteLine(dato);`,
          options: [
            'Registrar("hola");',
            'Registrar(5);',
            'Registrar(new List<int>());',
            'Registrar(true);',
          ],
          answers: [0, 2],
          why: 'where T : class exige un tipo por referencia. string y List lo son. int y bool son tipos por valor, así que el compilador rechaza esas llamadas.',
        },
        {
          type: 'truefalse',
          q: 'Una clase que no declaró el evento puede dispararlo con objeto.Evento?.Invoke(), siempre que el evento sea public.',
          answer: false,
          reasons: [
            'public permite cualquier operación, por lo que también se puede disparar',
            'Un evento solo se puede disparar una vez durante la vida del objeto',
            'La palabra event limita a los de fuera a suscribirse o darse de baja',
          ],
          reason: 2,
          why: 'public permite ver el evento, pero event restringe lo que se hace con él desde fuera. Solo la clase que lo declara decide cuándo avisar.',
        },
      ],
      exercise: {
        type: 'output',
        prompt: '¿Qué escribe este programa? Escribe la salida exacta.',
        code: cs`var caja = new Caja();
void Sumar(int x) => Console.WriteLine($"A{x}");

caja.Cobrado += Sumar;
caja.Cobrado += x => Console.WriteLine($"B{x * 2}");
caja.Cobrar(4);
caja.Cobrado -= Sumar;
caja.Cobrar(1);

T Menor<T>(T a, T b) where T : IComparable<T> => a.CompareTo(b) <= 0 ? a : b;
Console.WriteLine(Menor("sol", "luna"));

class Caja
{
    public event Action<int>? Cobrado;
    public void Cobrar(int monto) => Cobrado?.Invoke(monto);
}`,
        answer: 'A4\nB8\nB2\nluna',
        why: 'El primer cobro avisa a los dos suscriptores, en el orden en que se suscribieron. Después se quita Sumar y queda solo la lambda. En textos, «menor» es el que va antes en orden alfabético.',
      },
    },

    // Lección 6: async/await, Task, ValueTask, ConfigureAwait, deadlocks y cancelación
    6: {
      questions: [
        {
          type: 'choice',
          q: 'Cada búsqueda tarda 300 ms. ¿Cuánto tarda, aproximadamente, este código?',
          code: cs`var primera = BuscarAsync();
var a = await primera;
var b = await BuscarAsync();

async Task<int> BuscarAsync()
{
    await Task.Delay(300);
    return 1;
}`,
          options: ['300 ms', '0 ms', '600 ms', '900 ms'],
          answer: 2,
          why: 'La segunda búsqueda no empieza hasta que termina la primera. Guardar la tarea en una variable no basta: hay que iniciar las dos antes de esperar, por ejemplo con Task.WhenAll.',
        },
        {
          type: 'choice',
          q: '¿Qué escribe este programa?',
          code: cs`using var cts = new CancellationTokenSource(100);

try
{
    await DescargarAsync(cts.Token);
    Console.WriteLine("Terminado");
}
catch (OperationCanceledException)
{
    Console.WriteLine("Cancelado");
}

async Task DescargarAsync(CancellationToken token)
{
    await Task.Delay(500);
}`,
          options: ['Cancelado', 'Terminado', 'Primero Terminado y luego Cancelado', 'No escribe nada'],
          answer: 1,
          why: 'El método recibe el token pero nunca lo usa: no lo pasa a Task.Delay ni lo revisa. La cancelación es cooperativa, así que espera los 500 ms y termina con normalidad.',
        },
        {
          type: 'case',
          scenario: 'Un sitio en ASP.NET Core funciona bien con pocas visitas. Con muchas, las respuestas se vuelven muy lentas aunque el procesador casi no trabaja. El código llama a la base de datos con .Result.',
          q: '¿Qué harías?',
          options: [
            'Usar await en toda la cadena de llamadas, hasta el punto de entrada',
            'Añadir ConfigureAwait(false) antes de cada .Result y dejar lo demás',
            'Cambiar todas las Task por ValueTask y seguir leyendo con .Result',
            'Cambiar .Result por .Wait() para que la espera sea más corta',
          ],
          answer: 0,
          why: '.Result deja un hilo parado en cada visita y se agotan los hilos disponibles. await los libera mientras responde la base de datos. ValueTask o .Wait() no quitan el bloqueo.',
        },
        {
          type: 'case',
          scenario: 'En una aplicación de ventanas, al pulsar un botón la pantalla se congela para siempre. El botón ejecuta: var texto = LeerAsync().Result; y LeerAsync hace await sin ConfigureAwait.',
          q: '¿Por qué ocurre?',
          options: [
            'La lectura es tan grande que .Result necesita varios hilos a la vez',
            'El recolector de basura elimina la tarea antes de que termine',
            'await crea un hilo nuevo que nunca llega a empezar su trabajo',
            'El hilo de la pantalla espera la tarea, y la tarea espera a ese hilo',
          ],
          answer: 3,
          why: 'Es un deadlock: .Result bloquea el hilo de la pantalla y el await interno necesita volver justamente a él. Se arregla usando await en el botón.',
        },
        {
          type: 'multi',
          q: 'Marca todas las afirmaciones correctas.',
          options: [
            'Una ValueTask debe esperarse una sola vez',
            'await hace que la base de datos responda más rápido',
            'ConfigureAwait(false) suele convenir en el código de una librería',
            'ValueTask es siempre mejor opción que Task',
            'Un método async void no permite que quien lo llama lo espere',
          ],
          answers: [0, 2, 4],
          why: 'ValueTask ahorra memoria solo en casos concretos y tiene reglas más estrictas. await no acelera la operación: libera el hilo mientras tanto. async void no devuelve nada que esperar, ni permite atrapar sus errores.',
        },
        {
          type: 'truefalse',
          q: 'Al activar un CancellationToken, .NET detiene de inmediato cualquier método que lo haya recibido.',
          answer: false,
          reasons: [
            'La señal destruye el hilo, pero lo hace solo después del siguiente await',
            'El token es un aviso: el código tiene que pasarlo o revisarlo para detenerse',
            'La señal solo funciona con métodos que devuelven ValueTask en lugar de Task',
          ],
          reason: 1,
          why: 'La cancelación es cooperativa. Si el método ignora el token, sigue hasta el final. Así ningún trabajo se corta a la mitad sin que su código lo permita.',
        },
      ],
      exercise: {
        type: 'output',
        prompt: '¿Qué escribe este programa? Escribe la salida exacta.',
        code: cs`Console.WriteLine("inicio");
var tarea = CocinarAsync();
Console.WriteLine("espero");
Console.WriteLine(await tarea);
Console.WriteLine("fin");

async Task<string> CocinarAsync()
{
    Console.WriteLine("enciendo");
    await Task.Delay(100);
    Console.WriteLine("apago");
    return "plato";
}`,
        answer: 'inicio\nenciendo\nespero\napago\nplato\nfin',
        why: 'El método empieza a ejecutarse al llamarlo y avanza hasta su primer await que tenga que esperar. Ahí devuelve el control y se escribe «espero». Luego la tarea continúa y entrega el resultado.',
      },
    },

    // Lección 7: stack, heap, garbage collector, IDisposable y using
    7: {
      questions: [
        {
          type: 'choice',
          q: '¿En qué orden se escriben los mensajes?',
          code: cs`Probar();

void Probar()
{
    using (var a = new Recurso("A")) { }
    using var b = new Recurso("B");
    Console.Write("fin ");
}

class Recurso : IDisposable
{
    private readonly string nombre;

    public Recurso(string nombre)
    {
        this.nombre = nombre;
        Console.Write($"+{nombre} ");
    }

    public void Dispose() => Console.Write($"-{nombre} ");
}`,
          options: ['+A +B fin -A -B', '+A -A +B -B fin', '+A -A +B fin -B', '+A +B -A -B fin'],
          answer: 2,
          why: 'El using con llaves cierra A al llegar a su llave final, antes de crear B. El using sin llaves cierra B cuando termina el método, por eso «fin» sale antes que -B.',
        },
        {
          type: 'choice',
          q: 'En este código, ¿dónde se guarda el número de c.Total?',
          code: cs`var c = new Contador();
c.Total = 5;

class Contador { public int Total; }`,
          options: [
            'En el stack, porque int es un tipo por valor',
            'En el heap, dentro del objeto Contador',
            'En el stack, junto a la referencia c',
            'En el archivo del programa, sin usar memoria',
          ],
          answer: 1,
          why: 'El número forma parte de un objeto de una class, y los objetos viven en el heap. Que int sea un tipo por valor describe cómo se copia, no obliga a que esté en el stack.',
        },
        {
          type: 'case',
          scenario: 'Un servicio guarda en una lista estática cada petición que recibe, para «consultarla después». Nadie la vacía. Tras varios días, la memoria se llena y el servicio se cierra.',
          q: '¿Qué harías?',
          options: [
            'Guardar solo lo necesario y quitar de la lista lo que ya no se use',
            'Llamar a GC.Collect() después de atender cada petición',
            'Poner using a la lista para que libere sus elementos cada vez',
            'Convertir las peticiones en objetos muy grandes para otra generación',
          ],
          answer: 0,
          why: 'El recolector no puede liberar lo que sigue referenciado, y la lista referencia todo. Es una fuga de memoria. Forzar la limpieza no cambia nada mientras esas referencias existan.',
        },
        {
          type: 'case',
          scenario: 'Una aplicación abre una conexión a la base de datos en cada operación. Funciona al principio, pero después de un rato aparece el error «no quedan conexiones disponibles», aunque sobra memoria.',
          q: '¿Cuál es la solución adecuada?',
          options: [
            'Esperar, porque el recolector las cerrará en cuanto haga falta una nueva',
            'Comprar más memoria para que quepan más conexiones abiertas a la vez',
            'Declarar cada conexión con using, para cerrarla al terminar la operación',
            'Guardar todas las conexiones en una lista para reutilizarlas más tarde',
          ],
          answer: 2,
          why: 'El recolector se activa según la memoria, no según las conexiones libres. using llama a Dispose() en cuanto terminas, incluso si hay un error. Acumularlas en una lista las mantiene abiertas.',
        },
        {
          type: 'multi',
          q: 'Marca todas las afirmaciones correctas sobre el recolector de basura.',
          options: [
            'Revisa la generación 0 más a menudo que la generación 2',
            'Un objeto que sobrevive a una limpieza puede pasar a la siguiente generación',
            'Libera un objeto en el instante exacto en que dejas de usarlo',
            'Los objetos muy grandes van a una zona aparte del heap',
            'Conviene llamarlo a mano con frecuencia para acelerar el programa',
          ],
          answers: [0, 1, 3],
          why: 'Los objetos nuevos suelen morir pronto, por eso la generación 0 se revisa más. Los que sobreviven envejecen. No hay un momento exacto de liberación, y forzar limpiezas normalmente empeora el rendimiento.',
        },
        {
          type: 'truefalse',
          q: 'El recolector de basura puede dejar en memoria un objeto que tu programa ya no va a usar nunca más.',
          answer: true,
          reasons: [
            'El recolector nunca libera objetos creados a partir de una class',
            'Solo libera objetos que además tengan un método Dispose()',
            'Si todavía hay una referencia alcanzable al objeto, lo considera en uso',
          ],
          reason: 2,
          why: 'El recolector no adivina tus intenciones: mira si el objeto se puede alcanzar. Una lista olvidada o un evento sin darse de baja lo mantienen vivo.',
        },
      ],
      exercise: {
        type: 'output',
        prompt: '¿Qué escribe este programa? Escribe la salida exacta.',
        code: cs`Procesar(true);
Procesar(false);

void Procesar(bool falla)
{
    try
    {
        using var r = new Recurso();
        if (falla) throw new Exception();
        Console.WriteLine("ok");
    }
    catch
    {
        Console.WriteLine("error");
    }
}

class Recurso : IDisposable
{
    public Recurso() => Console.WriteLine("abre");
    public void Dispose() => Console.WriteLine("cierra");
}`,
        answer: 'abre\ncierra\nerror\nabre\nok\ncierra',
        why: 'using cierra el recurso al salir del bloque try, también cuando hay un error, y eso ocurre antes de entrar al catch. Sin error, primero se escribe «ok» y después se cierra.',
      },
    },

    // Lección 8: Big O, estructuras de datos y algoritmos
    8: {
      questions: [
        {
          type: 'choice',
          q: 'Con búsqueda binaria, ¿qué números se comparan, en orden, al buscar el 23?',
          code: cs`int[] datos = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91];
// medio = inicio + (fin - inicio) / 2;   las posiciones empiezan en 0`,
          options: ['2, 5, 8, 12, 16, 23', '23 directamente', '38, 12, 23', '16, 56, 23'],
          answer: 3,
          why: 'El primer medio es la posición 4 (el 16). Como 23 es mayor, queda de la posición 5 a la 9, cuyo medio es el 56. Como es menor, queda de la 5 a la 6, y el medio es el 23.',
        },
        {
          type: 'choice',
          q: 'Con 1 000 datos este método hace cerca de 500 000 comparaciones. Con 10 000 datos, ¿cuántas hará aproximadamente?',
          code: cs`bool HayRepetidos(int[] d)
{
    for (int i = 0; i < d.Length; i++)           // cada posición...
        for (int j = i + 1; j < d.Length; j++)   // ...con todas las siguientes
            if (d[i] == d[j]) return true;
    return false;
}
// Supón que no hay repetidos`,
          options: ['5 millones', '50 millones', '1 millón', '500 millones'],
          answer: 1,
          why: 'Cada dato se compara con los demás: es O(n²). Si los datos se multiplican por 10, el trabajo se multiplica por 100. Con un HashSet se resolvería en una sola pasada.',
        },
        {
          type: 'case',
          scenario: 'Tienes un mapa de estaciones unidas por tramos directos. Necesitas la ruta de una estación a otra con la menor cantidad de paradas.',
          q: '¿Qué enfoque usarías?',
          options: [
            'Recorrer el grafo en anchura, visitando primero las estaciones vecinas',
            'Ordenar las estaciones por nombre y aplicar búsqueda binaria',
            'Guardar las estaciones en una pila y sacar siempre la última que entró',
            'Usar two pointers, uno al principio y otro al final de la lista',
          ],
          answer: 0,
          why: 'Las estaciones y tramos forman un grafo. El recorrido en anchura visita primero las que están a una parada, luego a dos, y así sucesivamente, por lo que la primera llegada usa el mínimo de paradas.',
        },
        {
          type: 'case',
          scenario: 'Una función usa búsqueda binaria sobre la lista de matrículas, que están en orden de inscripción. A veces responde «no existe» para matrículas que sí están. Se hacen miles de consultas por minuto.',
          q: '¿Qué harías?',
          options: [
            'Repetir la búsqueda varias veces hasta que encuentre la matrícula',
            'Cambiar el cálculo del medio para empezar más cerca del final',
            'Usar two pointers sobre la lista en el orden de inscripción',
            'Cargar las matrículas en un HashSet y consultar ahí',
          ],
          answer: 3,
          why: 'La búsqueda binaria exige datos ordenados. Para muchas consultas de «¿existe?», el hashing responde en O(1) en promedio sin necesitar orden. Ordenar y mantener el orden también serviría.',
        },
        {
          type: 'multi',
          q: 'Marca todas las afirmaciones correctas sobre búsquedas y estructuras de datos.',
          options: [
            'Un árbol de búsqueda equilibrado permite buscar en O(log n)',
            'Un árbol que se vuelve una sola rama larga busca en O(n)',
            'Un HashSet mantiene sus elementos ordenados de menor a mayor',
            'Muchas colisiones hacen más lenta una búsqueda por hashing',
            'La búsqueda binaria funciona igual de bien con datos desordenados',
          ],
          answers: [0, 1, 3],
          why: 'La forma del árbol decide cuánto se descarta en cada paso. El hashing no guarda orden, y las colisiones obligan a revisar varios elementos en la misma casilla. La búsqueda binaria necesita datos ordenados.',
        },
        {
          type: 'truefalse',
          q: 'Con muy pocos datos, un algoritmo O(n) puede tardar más que uno O(n²).',
          answer: true,
          reasons: [
            'Con pocos datos, la computadora convierte los algoritmos O(n²) en O(1)',
            'Big O describe cómo crece el trabajo, no cuánto cuesta cada paso en segundos',
            'O(n) siempre usa más memoria, y por eso siempre tarda más al empezar',
          ],
          reason: 1,
          why: 'Si cada paso del O(n) es caro, o tiene preparación previa, puede perder con pocos datos. Cuando los datos crecen lo suficiente, el O(n²) termina siendo mucho peor.',
        },
      ],
      exercise: {
        type: 'output',
        prompt: '¿Qué escribe este programa? Escribe la salida exacta.',
        code: cs`var pila = new Stack<int>();
var cola = new Queue<int>();
foreach (var n in new[] { 1, 2, 3 })
{
    pila.Push(n);
    cola.Enqueue(n);
}

pila.Push(cola.Dequeue());
cola.Enqueue(pila.Pop());
cola.Enqueue(pila.Pop());

Console.WriteLine(string.Join(" ", cola));   // del primero al último
Console.WriteLine(pila.Pop());
Console.WriteLine(pila.Count);`,
        answer: '2 3 1 3\n2\n1',
        why: 'La cola entrega el 1, que entra y sale de la pila y vuelve al final de la cola. Luego sale el 3 de la pila y también pasa a la cola. En la pila quedan 1 y 2, con el 2 arriba.',
      },
    },
  },

  exam: [
    {
      type: 'choice',
      q: '¿Qué escribe este programa?',
      code: cs`var original = new List<Producto> { new Producto { Precio = 10 } };
var copia = original.ToList();

copia[0].Precio = 99;
copia.Add(new Producto { Precio = 5 });

Console.WriteLine($"{original[0].Precio} {original.Count}");

class Producto { public int Precio; }`,
      options: ['10 1', '99 2', '99 1', '10 2'],
      answer: 2,
      why: 'ToList crea otra lista, así que añadir a la copia no cambia la cantidad de la original. Pero Producto es una class: las dos listas guardan referencias al mismo objeto, y su precio cambia para ambas.',
    },
    {
      type: 'case',
      scenario: 'Una tienda usa class Direccion con calle y ciudad. Para no repetir envíos, guarda las direcciones en un HashSet. Aun así, dos direcciones escritas exactamente igual quedan las dos.',
      q: '¿Qué cambio lo resuelve de forma más sencilla?',
      options: [
        'Cambiar el HashSet por una List y añadir siempre al final',
        'Declarar Direccion como record, para que se compare por su contenido',
        'Hacer que las propiedades de Direccion tengan private set',
        'Crear una clase hija de Direccion para cada ciudad de envío',
      ],
      answer: 1,
      why: 'HashSet usa la comparación del tipo para detectar repetidos. Una class normal compara si es el mismo objeto; un record compara los datos.',
    },
    {
      type: 'case',
      scenario: 'La clase Empleado tiene PedirVacaciones(). Contratista hereda de ella para reutilizar el nombre y el pago, pero su PedirVacaciones() lanza un error. El proceso anual falla al llegar al primer contratista.',
      q: '¿Qué rediseño es mejor?',
      options: [
        'Atrapar el error en el proceso anual y continuar con el siguiente empleado',
        'Hacer que Empleado herede de Contratista, para invertir la relación',
        'Sacar las vacaciones a un contrato que solo cumplan quienes las tienen',
        'Dejar vacío el método del contratista para que no lance ningún error',
      ],
      answer: 2,
      why: 'El hijo no puede cumplir lo que promete el padre, así que se rompe la L. Un contrato separado hace que solo se pidan vacaciones a quien puede. Vaciar el método o atrapar el error oculta el problema.',
    },
    {
      type: 'multi',
      q: 'Marca todo lo que ayuda a añadir un nuevo tipo de notificación sin editar el código que ya envía las demás.',
      options: [
        'Que el código use una interfaz INotificacion con un método Enviar()',
        'Que cada tipo de notificación cumpla esa interfaz en su propia clase',
        'Que el código decida con un switch según el nombre del tipo',
        'Que la clase que avisa reciba la notificación desde fuera',
        'Que la clase que avisa cree con new cada notificación concreta',
      ],
      answers: [0, 1, 3],
      why: 'El polimorfismo permite llamar a Enviar() sin saber cuál es. Recibirla desde fuera evita que la clase dependa de una concreta. Un switch o un new obligan a editarla con cada tipo nuevo.',
    },
    {
      type: 'truefalse',
      q: 'Si una clase recibe todo lo que necesita por el constructor, ya cumple el principio de inversión de dependencias.',
      answer: false,
      reasons: [
        'Puede estar recibiendo una clase concreta en lugar de depender de un contrato',
        'El principio prohíbe usar el constructor y exige crear los objetos dentro',
        'El principio solo se aplica a clases abstractas con métodos virtuales',
      ],
      reason: 0,
      why: 'Recibir desde fuera es inyección de dependencias, una técnica. El principio D pide depender de contratos. Si el constructor exige un SqlRepositorio concreto, la regla sigue atada al detalle.',
    },
    {
      type: 'choice',
      q: '¿Qué escribe este programa?',
      code: cs`IAnimal[] animales = [new Perro(), new Cachorro()];
foreach (var a in animales) Console.Write(a.Hablar() + " ");

interface IAnimal { string Hablar(); }

class Perro : IAnimal
{
    public virtual string Hablar() => "guau";
}

class Cachorro : Perro
{
    public override string Hablar() => "guii";
}`,
      options: ['guau guau', 'guau guii', 'guii guii', 'No compila'],
      answer: 1,
      why: 'Cachorro cumple IAnimal porque hereda de Perro, y reemplaza Hablar. Aunque la variable sea del tipo de la interfaz, se ejecuta el método del objeto real.',
    },
    {
      type: 'choice',
      q: '¿Qué escribe este programa?',
      code: cs`var edades = new List<int> { 15, 20, 30 };

var adultos = edades.Where(e => e >= 18).ToList();
var menores = edades.Where(e => e < 18);

edades.Add(40);
edades.Add(10);

Console.WriteLine($"{adultos.Count} {menores.Count()}");`,
      options: ['3 2', '2 1', '3 1', '2 2'],
      answer: 3,
      why: 'adultos se guardó con ToList antes de añadir nada: 2. menores es solo la consulta y se ejecuta al contar, cuando ya están el 15 y el 10: 2.',
    },
    {
      type: 'case',
      scenario: 'Una caja registradora tiene 80 000 productos. Cada vez que se escanea un código, recorre una List hasta encontrar el producto. Los clientes esperan demasiado. Los productos casi nunca cambian.',
      q: '¿Qué estructura elegirías?',
      options: [
        'Un Dictionary con el código como clave y el producto como valor',
        'Un HashSet de productos, recorrido hasta encontrar el código',
        'Una cola, para atender los códigos en el orden en que llegan',
        'Una pila, para que el último producto usado quede siempre arriba',
      ],
      answer: 0,
      why: 'Necesitas obtener un dato a partir de una clave: eso es un Dictionary, O(1) en promedio. Recorrer un HashSet sigue siendo O(n), y las pilas y colas no sirven para buscar.',
    },
    {
      type: 'choice',
      q: '¿Qué escribe este programa?',
      code: cs`int Aplicar(int valor, Func<int, int> primero, Func<int, int> segundo)
    => segundo(primero(valor));

Console.WriteLine(Aplicar(3, n => n + 2, n => n * 10));`,
      options: ['32', '50', '15', '30'],
      answer: 1,
      why: 'primero se ejecuta por dentro: 3 + 2 es 5. Luego segundo recibe ese 5 y lo multiplica por 10. El orden lo decide cómo se llaman, no cómo se leen en los parámetros.',
    },
    {
      type: 'multi',
      q: 'Marca todo lo que puede causar que la memoria de un programa crezca sin parar.',
      options: [
        'Suscribirse a un evento de un objeto de larga vida y no darse de baja',
        'Crear variables locales de tipo int dentro de un método corto',
        'Añadir datos a una lista estática que nunca se vacía',
        'Declarar un objeto IDisposable con using',
      ],
      answers: [0, 2],
      why: 'En los dos casos queda una referencia que impide al recolector liberar los objetos. Las variables locales desaparecen al terminar el método, y using ayuda a soltar recursos.',
    },
    {
      type: 'case',
      scenario: 'Una pantalla pide el perfil, los pedidos y los avisos del usuario. Cada petición tarda 1 segundo y ninguna necesita el resultado de otra. Hoy la pantalla tarda 3 segundos.',
      q: '¿Qué cambio harías?',
      options: [
        'Usar .Result en las tres para evitar el costo que añade await',
        'Usar ValueTask en las tres peticiones y esperar una tras otra',
        'Iniciar las tres tareas y esperarlas juntas con Task.WhenAll',
        'Añadir ConfigureAwait(false) a cada await, en el mismo orden',
      ],
      answer: 2,
      why: 'Al iniciarlas juntas, el total se acerca a la petición más lenta: 1 segundo. Ni ValueTask ni ConfigureAwait hacen que dos esperas seguidas se solapen.',
    },
    {
      type: 'truefalse',
      q: 'Cambiar una consulta lenta a async y await hará que la base de datos la resuelva en menos tiempo.',
      answer: false,
      reasons: [
        'await reparte la consulta entre varios hilos, pero solo con ValueTask',
        'await libera el hilo durante la espera, pero la consulta hace el mismo trabajo',
        'await ejecuta la consulta en tu programa en lugar de la base de datos',
      ],
      reason: 1,
      why: 'La asincronía mejora cuántas cosas puede atender tu programa mientras espera. Para que la consulta tarde menos hay que mejorar la consulta o los datos.',
    },
    {
      type: 'choice',
      q: '¿Qué escribe este programa?',
      code: cs`try
{
    Leer();
}
catch
{
    Console.Write("C");
}

void Leer()
{
    using var archivo = new Archivo();
    Console.Write("A");
    throw new Exception();
}

class Archivo : IDisposable
{
    public void Dispose() => Console.Write("D");
}`,
      options: ['ADC', 'ACD', 'AC', 'AD'],
      answer: 0,
      why: 'Se escribe A, ocurre el error y, al salir del método, using llama a Dispose antes de que el catch de fuera reciba el control.',
    },
    {
      type: 'truefalse',
      q: 'Un programa puede quedarse sin poder abrir archivos o conexiones aunque el recolector de basura funcione correctamente.',
      answer: true,
      reasons: [
        'El recolector solo limpia el stack, y los archivos se guardan en el heap',
        'El recolector se detiene en cuanto el programa abre un primer archivo',
        'El recolector actúa según la memoria, no cuando necesitas liberar un recurso',
      ],
      reason: 2,
      why: 'Los recursos como conexiones son limitados y el recolector no decide cuándo soltarlos. Para eso están IDisposable y using.',
    },
    {
      type: 'case',
      scenario: 'Un editor de texto necesita la función «deshacer»: cada vez que se pulsa, se revierte el cambio más reciente que todavía no se ha revertido.',
      q: '¿Qué estructura guarda mejor los cambios?',
      options: [
        'Una cola, que entrega primero el cambio más antiguo',
        'Un HashSet, que evita guardar dos cambios iguales',
        'Un Dictionary con el texto del cambio como clave',
        'Una pila, que entrega primero lo último que entró',
      ],
      answer: 3,
      why: 'Deshacer sigue el orden inverso al de los cambios, que es exactamente lo que hace una pila. La cola revertiría el más antiguo, y un HashSet perdería cambios repetidos y el orden.',
    },
    {
      type: 'choice',
      q: '¿Qué escribe este programa?',
      code: cs`var vistos = new HashSet<int>();
int[] datos = [4, 7, 4, 9, 7];

foreach (var n in datos)
{
    if (!vistos.Add(n)) Console.Write(n + " ");   // ! significa "no"
}`,
      options: ['4 7 9', '4 7', '9', '7 4'],
      answer: 1,
      why: 'Add devuelve False cuando el número ya estaba. Eso ocurre con el segundo 4 y el segundo 7, en ese orden. Es una forma de hallar repetidos en una sola pasada gracias al hashing.',
    },
  ],
};
