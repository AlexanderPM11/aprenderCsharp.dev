import { route, audit } from '../../../../server/app.js';
export const POST = route(() => {
  const result = audit.verify();
  return {
    ...result,
    message: result.ok
      ? `Registro íntegro: ${result.entries} entradas.`
      : `El registro fue alterado a partir de la entrada ${result.brokenAt}.`,
  };
}, { permission: 'audit.view' });