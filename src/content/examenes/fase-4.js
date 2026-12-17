// Examen de la fase 4: arquitectura y patrones.
export default [
  {
    q: 'En Clean Architecture, ¿hacia dónde apuntan las dependencias?',
    options: ['Del Domain hacia la base de datos', 'Hacia adentro, hacia las reglas del negocio', 'De cada capa hacia la API', 'En cualquier dirección'],
    answer: 1,
    why: 'El centro (Domain) no conoce los detalles técnicos. Las capas de fuera dependen de las de dentro.',
  },
  {
    q: 'Application necesita guardar pedidos sin conocer la base de datos. ¿Qué hace?',
    options: ['Define una interfaz (puerto) que Infrastructure implementa', 'Escribe SQL dentro de Domain', 'Referencia directamente al proyecto Infrastructure', 'Guarda todo en la API'],
    answer: 0,
    why: 'Con un puerto, Application dice lo que necesita y un adaptador de fuera lo cumple.',
  },
  {
    q: '¿Cuál es el mejor ejemplo de value object?',
    options: ['Un cliente con su Id', 'Un pedido que cambia de estado', 'Una cantidad de dinero con su moneda', 'Una conexión a la base de datos'],
    answer: 2,
    why: 'Solo importan sus valores: dos cantidades iguales son intercambiables.',
  },
  {
    q: 'En un agregado, ¿qué papel tiene la raíz?',
    options: ['Guardar los registros de errores', 'Mostrar la pantalla', 'Enviar los mensajes al broker', 'Ser la única puerta para cambiar el grupo y proteger sus reglas'],
    answer: 3,
    why: 'Todo cambio pasa por la raíz, así las reglas del conjunto se comprueban siempre.',
  },
  {
    q: '¿Qué afirmación sobre CQRS es correcta?',
    options: ['Exige dos bases de datos', 'Separa las operaciones que cambian datos de las que los consultan', 'Solo se puede hacer con MediatR', 'Sustituye a Entity Framework Core'],
    answer: 1,
    why: 'CQRS es una separación en el código. MediatR y las bases separadas son opcionales.',
  },
  {
    q: 'Tu programa debe poder calcular impuestos de varias formas e intercambiarlas. ¿Qué patrón encaja?',
    options: ['Strategy', 'Singleton', 'Adapter', 'Observer'],
    answer: 0,
    why: 'Strategy pone cada forma de calcular detrás del mismo contrato.',
  },
  {
    q: '¿Para qué sirve el patrón Outbox?',
    options: ['Para cifrar los mensajes', 'Para que los consumidores respondan al instante', 'Para guardar datos y mensaje en la misma transacción y enviarlo después', 'Para eliminar la necesidad de una base de datos'],
    answer: 2,
    why: 'Evita que los datos se guarden y el aviso se pierda si algo falla entre ambos pasos.',
  },
  {
    q: 'Un servicio externo falla casi siempre desde hace un minuto. ¿Qué evita seguir insistiendo?',
    options: ['Un retry sin límite', 'Un value object', 'Un API Gateway sin configurar', 'Un circuit breaker'],
    answer: 3,
    why: 'El cortacircuitos abre y rechaza de inmediato durante un tiempo, para dar margen a la recuperación.',
  },
  {
    q: 'Necesitas un trabajo que no se pierda si la aplicación se reinicia y que se reintente solo. ¿Qué eliges?',
    options: ['Una variable en memoria', 'Hangfire con almacenamiento en base de datos', 'Un bucle dentro de la petición', 'Un hub de SignalR'],
    answer: 1,
    why: 'Hangfire guarda cada trabajo y lo reintenta cuando falla.',
  },
  {
    q: 'La página de un cliente debe actualizarse en cuanto cambia su envío, sin recargar. ¿Qué usas?',
    options: ['Un Singleton', 'Un monolito modular', 'SignalR', 'Una migración de base de datos'],
    answer: 2,
    why: 'SignalR mantiene la conexión abierta y el servidor envía el aviso al momento.',
  },
];
