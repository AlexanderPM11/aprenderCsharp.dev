// Cómo se muestran tamaños y fechas de las copias en el panel.
const date = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' });

export const when = (time) => date.format(time);

export function size(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = -1;
  do {
    value /= 1024;
    unit++;
  } while (value >= 1024 && unit < units.length - 1);
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
}
