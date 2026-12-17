// El archivo de una importación viaja en el JSON, en base64.
import { fail } from '../server/errors.js';

/** Tope del cuerpo: el mayor archivo configurable (4 MB) en base64, con holgura. */
export const MAX_UPLOAD = 6_000_000;

export function uploaded(data, limitKB) {
  if (typeof data?.content !== 'string' || !data.content) fail(400, 'Elige un archivo.');
  const content = Buffer.from(data.content, 'base64');
  if (content.length > limitKB * 1024) fail(413, `El archivo admite como mucho ${limitKB} KB.`);
  return { type: String(data.type), format: String(data.format), content };
}
