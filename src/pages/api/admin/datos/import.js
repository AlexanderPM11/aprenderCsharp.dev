import { route, db, settings } from '../../../../server/app.js';
import { createTransfer, IMPORTS } from '../../../../server/transfer.js';
import { notify } from '../../../../server/settings.js';
import { MAX_UPLOAD, uploaded } from '../../../../lib/upload.js';

export const POST = route(({ data, audit }) => {
  const request = uploaded(data, settings.get('storage.maxImportKB'));
  const target = `data:${Object.hasOwn(IMPORTS, request.type) ? request.type : '?'}`;
  let result;
  try {
    result = createTransfer(db).commit(request);
  } catch (error) {
    audit('data.import', { target, result: 'error', detail: { format: request.format, message: error.message } });
    throw error;
  }
  audit('data.import', { target, detail: { format: request.format, ...result } });
  notify(db, settings, 'notifications.dataImport', {
    level: 'success', title: 'Importación de datos terminada', body: `${IMPORTS[request.type].label}: ${result.created} creados, ${result.skipped} omitidos.`,
  });
  return { ...result, message: `Importación terminada: ${result.created} creados, ${result.skipped} duplicados omitidos.` };
}, { permission: 'data.import', confirm: 'IMPORTAR', maxBytes: MAX_UPLOAD });
