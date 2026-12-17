// Examen de la fase 1: 10 preguntas que cubren las 8 lecciones.
export default [
  {
    q: 'Tienes un struct y escribes var b = a; y luego cambias un dato de b. ¿Qué ocurre con a?',
    options: ['Cambia igual que b', 'No cambia, porque b es una copia', 'Queda vacío (null)', 'El programa se detiene'],
    answer: 1,
    why: 'Un struct es un tipo por valor: al asignarlo se copia el dato completo.',
  },
  {
    q: 'La variable es string? nombre = null; ¿Qué muestra Console.WriteLine(nombre ?? "Invitado");?',
    options: ['null', 'Nada, porque falla', 'El signo ??', 'Invitado'],
    answer: 3,
    why: 'El operador ?? usa el valor de la derecha cuando el de la izquierda es null.',
  },
  {
    q: 'Una clase Auto necesita un Motor. ¿Qué diseño representa mejor la relación?',
    options: ['Auto tiene un Motor (composición)', 'Auto hereda de Motor', 'Motor hereda de Auto', 'Auto es una interfaz de Motor'],
    answer: 0,
    why: 'Un auto no es un motor, lo tiene como pieza. Eso es composición.',
  },
  {
    q: '¿Qué es el polimorfismo?',
    options: ['Ocultar los datos de un objeto', 'Copiar una clase completa en otra', 'Que la misma orden produzca comportamientos distintos según el objeto', 'Guardar muchos datos en una lista'],
    answer: 2,
    why: 'Por ejemplo, pedir Sonido() a un perro y a un gato da respuestas diferentes.',
  },
  {
    q: 'Para añadir una forma de pago nueva creas otra clase, sin modificar el código que ya cobraba. ¿Qué principio SOLID aplicas?',
    options: ['Sustitución de Liskov', 'Segregación de interfaces', 'Responsabilidad única', 'Abierto/cerrado'],
    answer: 3,
    why: 'El código queda abierto a crecer y cerrado a modificaciones en lo que ya funciona.',
  },
  {
    q: 'Buscas productos por su código miles de veces. ¿Qué colección es la más adecuada?',
    options: ['List, recorriéndola cada vez', 'Dictionary, con el código como clave', 'Una pila (Stack)', 'Una cola (Queue)'],
    answer: 1,
    why: 'Dictionary encuentra una clave en O(1) en promedio. Recorrer una lista cuesta O(n).',
  },
  {
    q: '¿Cuál de estos tipos sirve para guardar una función que recibe un texto y no devuelve nada?',
    options: ['Action<string>', 'Func<string>', 'List<string>', 'Task<string>'],
    answer: 0,
    why: 'Action representa funciones sin resultado. Func<string> describe una que no recibe nada y devuelve un texto.',
  },
  {
    q: 'Un método asíncrono devuelve Task<int>. ¿Cómo conviene obtener el número?',
    options: ['Con .Result', 'Llamando a .Wait() y después a .Result', 'Con await', 'Convirtiendo la Task a int'],
    answer: 2,
    why: 'await espera sin bloquear el hilo. .Result y .Wait() lo dejan parado y pueden causar bloqueos.',
  },
  {
    q: 'Abres un archivo desde tu programa. ¿Cómo te aseguras de que se cierre aunque ocurra un error?',
    options: ['Llamando a GC.Collect()', 'Declarándolo con using', 'Guardándolo en el stack', 'Esperando a que termine el programa'],
    answer: 1,
    why: 'using llama a Dispose() al salir del bloque, también si hubo un error.',
  },
  {
    q: '¿Qué condición necesitan los datos para usar la búsqueda binaria?',
    options: ['Que sean textos', 'Que no pasen de cien', 'Que estén en una cola', 'Que estén ordenados'],
    answer: 3,
    why: 'Solo con datos ordenados se puede saber qué mitad descartar.',
  },
];
