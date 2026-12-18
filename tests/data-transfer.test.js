// Exportar e importar datos (S4): formatos, nada secreto, fórmulas neutralizadas y todo o nada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../src/server/db.js';
import { seedContent } from '../src/server/content.js';
import { createService } from '../src/server/service.js';
import { createTransfer, DATASETS, toCsv, parseCsv, toXlsx, readXlsx } from '../src/server/transfer.js';

const setup = () => {
  const db = openDatabase(':memory:');
  seedContent(db);
  const service = createService(db);
  const ana = service.register({ name: 'Ana Pérez', email: 'ana@example.com', password: 'clave-segura-1' }).user;
  db.prepare("INSERT INTO completions VALUES (?, 'fase-1/leccion-1', 1000)").run(ana.id);
  db.prepare("INSERT INTO attempts VALUES ('a1', ?, 'quiz', 'fase-1/leccion-1', '[]', 1, 2000, 90, 1)").run(ana.id);
  db.prepare("INSERT INTO certificates (code, user_id, course_id, name, issued_at, course_title, lesson_count, exam_count) VALUES ('CS-AAAA', ?, 1, 'Ana Pérez', 3000, 'C#', 1, 1)").run(ana.id);
  return { db, service, ana, transfer: createTransfer(db) };
};
const count = (db, table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;

test('every dataset exports rows that match its columns and carries no secrets', () => {
  const { db, transfer } = setup();
  const hash = db.prepare('SELECT password FROM users').get().password;
  const token = db.prepare('SELECT token_hash FROM sessions').get().token_hash;
  for (const name of Object.keys(DATASETS)) {
    for (const format of ['csv', 'json', 'xlsx']) {
      const file = transfer.export(name, format);
      assert.ok(file.rows > 0, `${name} sin filas`);
      assert.match(file.filename, new RegExp(`^${DATASETS[name].file}-\\d{4}-\\d{2}-\\d{2}\\.${format}$`));
      const text = format === 'xlsx' ? JSON.stringify(readXlsx(file.bytes)) : file.bytes.toString();
      for (const secret of [hash, hash.split(':')[1], token]) assert.ok(!text.includes(secret), `${name}.${format} lleva un secreto`);
    }
  }
  const users = JSON.parse(transfer.export('users', 'json').bytes).rows;
  assert.deepEqual([users[0].correo, users[0].rol, users[0].estado, users[0].lecciones], ['ana@example.com', 'estudiante', 'activa', 1]);
  const enrollment = JSON.parse(transfer.export('enrollments', 'json').bytes).rows[0];
  assert.deepEqual([enrollment.correo, enrollment.lecciones, enrollment.certificado], ['ana@example.com', 1, 'CS-AAAA']);
  assert.equal(JSON.parse(transfer.export('results', 'json').bytes).rows[0].nota, 90);
  assert.throws(() => transfer.export('sessions', 'csv'), /no existe/);
  assert.throws(() => transfer.export('users', 'exe'), /formato/i);
});

test('exported statistics average the best grade for each person and evaluation', () => {
  const { db, ana, transfer } = setup();
  db.prepare("INSERT INTO attempts VALUES ('a2', ?, 'quiz', 'fase-1/leccion-1', '[]', 1, 2500, 30, 0)").run(ana.id);
  const stats = JSON.parse(transfer.export('statistics', 'json').bytes).rows;
  assert.equal(stats.find((row) => row.indicador === 'Evaluaciones enviadas').valor, 2);
  assert.equal(stats.find((row) => row.indicador === 'Nota media').valor, 90);
});

test('CSV cannot smuggle formulas and keeps quotes, commas and line breaks', () => {
  const rows = [['=1+1', '+2', '-3', '@x', 'a,"b"\nc', -5, '\tx']];
  const csv = toCsv(['a', 'b', 'c', 'd', 'e', 'f', 'g'], rows);
  const [, line] = parseCsv(csv);
  assert.deepEqual(line, ["'=1+1", "'+2", "'-3", "'@x", 'a,"b"\nc', '-5', "'\tx"]);
  assert.deepEqual(parseCsv('a;b\r\n1;"2;3"\r\n'), [['a', 'b'], ['1', '2;3']]);
});

test('the xlsx workbook round-trips text, numbers and awkward characters as text, never formulas', () => {
  const bytes = toXlsx('Datos', ['Nombre', 'Nota'], [['=HYPERLINK("x") & <ñ>\u0001', 90], ['', 0]]);
  assert.equal(bytes.subarray(0, 2).toString(), 'PK');
  assert.deepEqual(readXlsx(bytes), [['Nombre', 'Nota'], ['=HYPERLINK("x") & <ñ>', 90], ['', 0]]);
  assert.throws(() => readXlsx(Buffer.from('esto no es un zip')), /Excel/);
});

test('a users import previews errors and duplicates and writes nothing until confirmed without errors', () => {
  const { db, service, transfer } = setup();
  const csv = 'Nombre,Correo,Estado,Rol\nLuis Gómez,LUIS@example.com,,\nAna Pérez,ana@example.com,activa,estudiante\n'
    + 'Luis Gómez,luis@example.com,,\nX,no-es-correo,volando,\n';
  const request = { type: 'users', format: 'csv', content: Buffer.from(csv) };
  const preview = transfer.preview(request);
  assert.deepEqual([preview.total, preview.create, preview.duplicates.length, preview.errors.length], [4, 1, 2, 1]);
  assert.deepEqual(preview.duplicates.map((d) => d.row), [3, 4]);
  assert.equal(preview.errors[0].row, 5);
  assert.match(preview.errors[0].message, /nombre.*correo.*estado/i);
  assert.equal(count(db, 'users'), 1);
  assert.throws(() => transfer.commit(request), /errores/);
  assert.equal(count(db, 'users'), 1);

  const good = { type: 'users', format: 'csv', content: Buffer.from('Correo,Nombre,Rol,Estado\nluis@example.com,Luis Gómez,administrador,suspendida\nana@example.com,Ana Pérez,,\n') };
  assert.match(transfer.preview(good).warnings[0].message, /estudiante/);
  assert.deepEqual(transfer.commit(good), { created: 1, skipped: 1 });
  const luis = db.prepare("SELECT * FROM users WHERE email = 'luis@example.com'").get();
  assert.deepEqual([luis.name, luis.role, luis.status], ['Luis Gómez', 'student', 'suspended']);
  // La cuenta importada no tiene contraseña utilizable.
  assert.equal(service.checkPassword(luis.id, ''), false);
  assert.throws(() => service.login({ email: 'luis@example.com', password: luis.password }), /incorrectos/);
  // Repetir la misma importación no duplica nada.
  assert.deepEqual(transfer.commit(good), { created: 0, skipped: 2 });
});

test('an exported file can be imported back and a failing insert leaves nothing behind', () => {
  const { db, transfer } = setup();
  for (const format of ['csv', 'json', 'xlsx']) {
    const preview = transfer.preview({ type: 'users', format, content: transfer.export('users', format).bytes });
    assert.deepEqual([preview.errors, preview.create, preview.duplicates.length], [[], 0, 1], format);
  }
  db.exec("CREATE TRIGGER stop BEFORE INSERT ON users WHEN NEW.email = 'b@example.com' BEGIN SELECT RAISE(ABORT, 'no'); END");
  const content = Buffer.from(JSON.stringify([{ nombre: 'Uno Dos', correo: 'a@example.com' }, { nombre: 'Tres Cuatro', correo: 'b@example.com' }]));
  assert.throws(() => transfer.commit({ type: 'users', format: 'json', content }));
  assert.equal(count(db, 'users'), 1);
});

test('a progress import checks accounts, lessons and dates and skips what is already there', () => {
  const { db, transfer } = setup();
  const rows = [
    { correo: 'ana@example.com', leccion: 'fase-1/leccion-1' },
    { correo: 'ana@example.com', leccion: 'fase-1/leccion-2', completada: '2025-03-04T10:00:00.000Z' },
    // Excel guarda las fechas como número de días.
    { correo: 'ana@example.com', leccion: 'fase-1/leccion-3', completada: 45000 },
  ];
  const request = (list) => ({ type: 'progress', format: 'json', content: Buffer.from(JSON.stringify(list)) });
  const bad = transfer.preview(request([...rows, { correo: 'nadie@example.com', leccion: 'fase-9/x', completada: 'ayer' }]));
  assert.equal(bad.errors.length, 1);
  assert.match(bad.errors[0].message, /cuenta.*lección.*fecha/i);
  assert.deepEqual(transfer.commit(request(rows)), { created: 2, skipped: 1 });
  assert.equal(db.prepare("SELECT completed_at FROM completions WHERE lesson_id = 'fase-1/leccion-2'").get().completed_at, Date.parse('2025-03-04T10:00:00Z'));
  assert.equal(db.prepare("SELECT completed_at FROM completions WHERE lesson_id = 'fase-1/leccion-3'").get().completed_at, Date.UTC(2023, 2, 15));
});

test('unreadable, empty, oversized or unknown imports are refused with a reason', () => {
  const { transfer } = setup();
  const preview = (content, extra = {}) => () => transfer.preview({ type: 'users', format: 'json', content: Buffer.from(content), ...extra });
  assert.throws(preview('{no'), /JSON/);
  assert.throws(preview('[]'), /filas/);
  assert.throws(preview('a,b\n1,2', { format: 'csv' }), /columnas/i);
  assert.throws(preview('[]', { type: 'certificates' }), /no se puede importar/i);
  assert.throws(preview(`Nombre,Correo\n${'Ana Pérez,a@b.cc\n'.repeat(5001)}`, { format: 'csv' }), /5000/);
});
