// Estado de una tabla del panel en la dirección (?q=&sort=&dir=&page=&filtros): sirve sin JavaScript.

export function tableQuery(url, { sortable = [], defaultSort = sortable[0], defaultDir = 'asc', filters = [], pageSize = 25 } = {}) {
  const read = (name) => url.searchParams.get(name)?.trim().slice(0, 100) ?? '';
  const sort = sortable.includes(read('sort')) ? read('sort') : defaultSort;
  const dir = ['asc', 'desc'].includes(read('dir')) ? read('dir') : defaultDir;
  const page = Math.min(Math.max(Math.trunc(Number(read('page'))) || 1, 1), 1_000_000);
  return {
    q: read('q'), sort, dir, page, limit: pageSize, offset: (page - 1) * pageSize,
    filters: Object.fromEntries(filters.map((name) => [name, read(name)])),
  };
}

/** Para listas pequeñas que ya están en memoria: busca, filtra, ordena y corta. */
export function paginate(rows, query, { search = [] } = {}) {
  const plain = (value) => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  let found = rows.filter((row) => !query.q || search.some((key) => plain(row[key]).includes(plain(query.q))));
  for (const [name, value] of Object.entries(query.filters)) {
    if (value) found = found.filter((row) => String(row[name]) === value);
  }
  if (query.sort) {
    const way = query.dir === 'desc' ? -1 : 1;
    found = found.toSorted((a, b) => way * (typeof a[query.sort] === 'number'
      ? a[query.sort] - b[query.sort]
      : String(a[query.sort] ?? '').localeCompare(String(b[query.sort] ?? ''), 'es')));
  }
  return { total: found.length, rows: found.slice(query.offset, query.offset + query.limit) };
}

/** La misma dirección con algunos parámetros cambiados (vacío = quitar). */
export function withParams(url, changes) {
  const params = new URLSearchParams(url.searchParams);
  for (const [name, value] of Object.entries(changes)) {
    if (value === '' || value === undefined || value === null) params.delete(name);
    else params.set(name, value);
  }
  const text = params.toString();
  return text ? `${url.pathname}?${text}` : url.pathname;
}
