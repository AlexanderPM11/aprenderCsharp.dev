export default [
  {
    q: 'Registras los middleware en este orden: A y después B. ¿En qué orden se ejecuta lo que va después de llamar a next?',
    options: ['Primero B y después A', 'Primero A y después B', 'Los dos a la vez', 'Solo se ejecuta el de A'],
    answer: 0,
    why: 'La petición entra por A y luego por B. La respuesta vuelve al revés, así que B termina antes que A.',
  },
  {
    q: '¿Por qué UseAuthentication debe ir antes de UseAuthorization?',
    options: [
      'Porque así el programa arranca más rápido',
      'Porque hay que saber quién es la persona antes de decidir qué puede hacer',
      'Porque UseAuthorization solo funciona en producción',
      'Porque el orden alfabético lo exige',
    ],
    answer: 1,
    why: 'La autorización usa la identidad que la autenticación acaba de comprobar.',
  },
  {
    q: 'Un servicio Singleton recibe en su constructor un servicio Scoped. ¿Qué problema es?',
    options: [
      'Un deadlock',
      'Un error de CORS',
      'Una captive dependency: el objeto de vida corta queda retenido',
      'Ninguno, es la forma recomendada',
    ],
    answer: 2,
    why: 'El Singleton se crea una vez, así que el objeto Scoped que recibió vive tanto como él y se comparte entre peticiones.',
  },
  {
    q: '¿Qué vida de servicio entrega un objeto nuevo cada vez que alguien lo pide?',
    options: ['Singleton', 'Scoped', 'Hosted', 'Transient'],
    answer: 3,
    why: 'Transient crea una instancia nueva en cada solicitud al contenedor.',
  },
  {
    q: 'Llega un producto con precio negativo a tu API. ¿Qué respuesta es la más adecuada?',
    options: [
      '200 con el texto "error"',
      '400 con un ProblemDetails que explique el campo incorrecto',
      '500 sin explicación',
      '204 sin contenido',
    ],
    answer: 1,
    why: 'El error está en los datos de quien pide (400), y ProblemDetails lo describe con un formato estándar.',
  },
  {
    q: '¿Dónde conviene guardar la contraseña de la base de datos mientras desarrollas en tu computadora?',
    options: [
      'En appsettings.json, dentro del repositorio',
      'En un comentario del código',
      'En los user secrets, fuera del proyecto',
      'En el nombre de la rama de Git',
    ],
    answer: 2,
    why: 'Los user secrets quedan fuera del proyecto, así que no se suben con el código.',
  },
  {
    q: '¿Qué indica una respuesta 403?',
    options: [
      'Sé quién eres, pero no tienes permiso',
      'La dirección no existe',
      'Has hecho demasiadas peticiones',
      'No se pudo comprobar quién eres',
    ],
    answer: 0,
    why: '403 es un fallo de autorización. Cuando no se sabe quién eres, el código es 401.',
  },
  {
    q: '¿Qué afirmación sobre CORS es correcta?',
    options: [
      'Sustituye a la autenticación',
      'Cifra los datos que viajan',
      'Impide que cualquier programa llame a tu API',
      'Es una regla que aplica el navegador sobre qué orígenes pueden leer las respuestas',
    ],
    answer: 3,
    why: 'CORS solo lo hace cumplir el navegador. Otros programas lo ignoran, por eso no reemplaza a la seguridad de la API.',
  },
  {
    q: 'Un cliente reintenta un pago porque se cortó la conexión. ¿Qué evita que se cobre dos veces?',
    options: [
      'Usar GET para pagar',
      'Enviar una clave de idempotencia que el servidor recuerde',
      'Paginar la respuesta',
      'Aumentar el tamaño del servidor',
    ],
    answer: 1,
    why: 'Con la misma clave, el servidor reconoce el reintento y devuelve el resultado anterior sin cobrar otra vez.',
  },
  {
    q: 'Quieres ver por dónde pasó una petición y cuánto tardó cada paso. ¿Qué señal usas?',
    options: ['Un health check', 'Una métrica de conteo', 'Una traza', 'Un appsettings'],
    answer: 2,
    why: 'La traza recoge el recorrido de una petición con la duración de cada paso.',
  },
];
