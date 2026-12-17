// Error con código HTTP: route() lo convierte en la respuesta. El mensaje lo ve la persona.
export class ServiceError extends Error {
  constructor(status, message, data = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export const fail = (status, message, data) => { throw new ServiceError(status, message, data); };
