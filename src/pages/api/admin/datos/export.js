import { route, db } from '../../../../server/app.js';
import { createTransfer } from '../../../../server/transfer.js';

export const GET = route(({ context, audit }) => {
  const dataset = context.url.searchParams.get('dataset') ?? '';
  const format = context.url.searchParams.get('format') ?? 'csv';
  const file = createTransfer(db).export(dataset, format);
  audit('data.export', { target: `data:${dataset}`, detail: { format, rows: file.rows } });
  return new Response(file.bytes, {
    headers: {
      'content-type': file.type,
      'content-disposition': `attachment; filename="${file.filename}"`,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}, { permission: 'data.export', body: false });
