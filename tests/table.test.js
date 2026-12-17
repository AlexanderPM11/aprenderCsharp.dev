import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tableQuery, paginate, withParams } from '../src/lib/table.js';

test('table state comes from the address and ignores what is not allowed', () => {
  const url = new URL('http://x/admin/u?q=%C3%A1na&sort=clave&dir=desc&page=-3&role=admin&otro=1');
  const query = tableQuery(url, { sortable: ['name'], filters: ['role'], pageSize: 2 });
  assert.deepEqual(query, { q: 'ána', sort: 'name', dir: 'desc', page: 1, limit: 2, offset: 0, filters: { role: 'admin' } });
  const rows = [{ name: 'Ana', role: 'admin' }, { name: 'Zoe', role: 'admin' }, { name: 'Bea', role: 'student' }];
  assert.deepEqual(paginate(rows, query, { search: ['name'] }), { total: 1, rows: [rows[0]] });
  assert.deepEqual(paginate(rows, { ...query, q: '' }, { search: ['name'] }).rows, [rows[1], rows[0]]);
  assert.equal(withParams(url, { q: '', page: 2, sort: '', dir: '', role: '', otro: '' }), '/admin/u?page=2');
});
