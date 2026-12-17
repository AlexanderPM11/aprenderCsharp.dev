import { route, db, settings } from '../../../../server/app.js';
import { createTransfer } from '../../../../server/transfer.js';
import { MAX_UPLOAD, uploaded } from '../../../../lib/upload.js';

// Solo revisa: no escribe nada.
export const POST = route(({ data }) => createTransfer(db).preview(uploaded(data, settings.get('storage.maxImportKB'))),
  { permission: 'data.import', maxBytes: MAX_UPLOAD });
