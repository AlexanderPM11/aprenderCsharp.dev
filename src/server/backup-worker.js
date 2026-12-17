// El trabajo pesado de las copias, para ejecutar en otro hilo (jobs.inWorker).
// inWorker envía la función como texto: TODO lo que use tiene que estar dentro de ella.
//
// Formato del archivo (.apcs):
//   "APCSBK01" | sal (16) | iv (12) | comprobación de clave (8) | cifrado AES-256-GCM | sello (16)
// Lo cifrado es gzip de: largo del manifiesto (4 bytes) | manifiesto JSON | cada entrada seguida.
// La cabecera va autenticada. La clave nunca está dentro.

export async function backupWorker(data, progress) {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const crypto = await import('node:crypto');
  const zlib = await import('node:zlib');
  const { pipeline } = await import('node:stream/promises');
  const { DatabaseSync } = await import('node:sqlite');

  const MAGIC = 'APCSBK01';
  const HEADER = MAGIC.length + 16 + 12 + 8;
  const TAG = 16;
  const FORMAT = 1;
  const DAMAGED = 'El archivo está dañado, incompleto o fue alterado.';
  const FOREIGN = 'Ese archivo no es una copia de seguridad de esta plataforma (o está incompleto).';

  const fail = (message) => { throw Object.assign(new Error(message), { expected: true }); };
  const derive = (salt) => crypto.scryptSync(data.secret, salt, 32);
  const checkOf = (key) => crypto.createHmac('sha256', key).update('clave').digest().subarray(0, 8);
  const hashFile = async (file) => {
    const hash = crypto.createHash('sha256');
    for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
    return hash.digest('hex');
  };

  function inspect(file) {
    const db = new DatabaseSync(file);
    try {
      const integrity = db.prepare('PRAGMA integrity_check').all().map((r) => r.integrity_check);
      if (integrity.length !== 1 || integrity[0] !== 'ok') fail('La base de datos de la copia no supera la comprobación de integridad.');
      const schemaVersion = db.prepare('PRAGMA user_version').get().user_version;
      if (schemaVersion > data.maxSchema) {
        fail(`La copia es de una versión más nueva de la plataforma (esquema ${schemaVersion}, este admite ${data.maxSchema}). Actualiza antes de restaurarla.`);
      }
      const count = (sql) => db.prepare(sql).get().n;
      const table = (name) => count(`SELECT COUNT(*) AS n FROM ${name}`);
      return {
        schemaVersion,
        counts: {
          users: table('users'),
          superadmins: count("SELECT COUNT(*) AS n FROM users WHERE role = 'superadmin' AND status = 'active'"),
          courses: table('courses'), modules: table('modules'), lessons: table('lessons'), questions: table('questions'),
          attempts: table('attempts'), completions: table('completions'), certificates: table('certificates'),
          settings: table('settings'),
        },
      };
    } finally {
      db.close();
    }
  }

  /** Archivos dentro de dir, como rutas con "/" y en orden. */
  function walk(dir, prefix = '') {
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name))
      .flatMap((item) => (item.isDirectory() ? walk(path.join(dir, item.name), `${prefix}${item.name}/`)
        : item.isFile() ? [prefix + item.name] : []));
  }

  async function pack() {
    const { staging, target, databasePath, filesDir } = data;
    fs.mkdirSync(path.join(staging, 'files'), { recursive: true });
    progress(5, 'Copiando la base de datos');
    const snapshot = path.join(staging, 'database.db');
    const live = new DatabaseSync(databasePath);
    try {
      live.exec('PRAGMA busy_timeout = 5000');
      live.exec(`VACUUM INTO '${snapshot.replaceAll("'", "''")}'`);
    } finally {
      live.close();
    }
    const info = inspect(snapshot);

    progress(25, 'Copiando los archivos subidos');
    const names = walk(filesDir);
    for (const name of names) {
      const copy = path.join(staging, 'files', ...name.split('/'));
      fs.mkdirSync(path.dirname(copy), { recursive: true });
      fs.copyFileSync(path.join(filesDir, ...name.split('/')), copy);
    }

    const entries = [];
    for (const name of ['database.db', ...names.map((n) => `files/${n}`)]) {
      const file = path.join(staging, ...name.split('/'));
      entries.push({ path: name, size: fs.statSync(file).size, sha256: await hashFile(file) });
    }
    const manifest = {
      format: 'aprendecsharp-backup', formatVersion: FORMAT, schemaVersion: info.schemaVersion,
      appVersion: data.appVersion, createdAt: data.createdAt,
      counts: { ...info.counts, files: names.length, filesBytes: entries.slice(1).reduce((n, e) => n + e.size, 0) },
      entries,
    };

    progress(45, 'Cifrando');
    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12);
    const key = derive(salt);
    const header = Buffer.concat([Buffer.from(MAGIC), salt, iv, checkOf(key)]);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(header);
    const json = Buffer.from(JSON.stringify(manifest));
    const length = Buffer.alloc(4);
    length.writeUInt32BE(json.length);
    async function* plain() {
      yield length;
      yield json;
      for (const entry of entries) yield* fs.createReadStream(path.join(staging, ...entry.path.split('/')));
    }
    const part = `${target}.part`;
    fs.writeFileSync(part, header, { flag: 'wx', mode: 0o600 });
    await pipeline(plain, zlib.createGzip(), cipher, fs.createWriteStream(part, { flags: 'a' }));
    fs.appendFileSync(part, cipher.getAuthTag());
    fs.renameSync(part, target);
    progress(65, 'Comprobando la copia');
    return { size: fs.statSync(target).size, sha256: await hashFile(target) };
  }

  /** Descifra en data.out y lo comprueba todo. Nada se usa si esto no termina bien. */
  async function unpack() {
    const { source, out } = data;
    const size = fs.statSync(source).size;
    const header = Buffer.alloc(HEADER);
    const tag = Buffer.alloc(TAG);
    const file = fs.openSync(source, 'r');
    try {
      if (size < HEADER + TAG || fs.readSync(file, header, 0, HEADER, 0) !== HEADER || header.toString('latin1', 0, 8) !== MAGIC) fail(FOREIGN);
      fs.readSync(file, tag, 0, TAG, size - TAG);
    } finally {
      fs.closeSync(file);
    }
    const key = derive(header.subarray(8, 24));
    if (!crypto.timingSafeEqual(checkOf(key), header.subarray(36, 44))) {
      fail('La clave no corresponde: no se pudo descifrar con la clave actual (la copia se cifró con otra BACKUP_KEY o backup.key).');
    }
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, header.subarray(24, 36));
    decipher.setAAD(header);
    decipher.setAuthTag(tag);
    progress(10, 'Descifrando y comprobando');

    let manifest = null;
    let pending = Buffer.alloc(0);
    let index = 0;
    let open = null;

    function parseManifest() {
      if (pending.length < 4) return false;
      const length = pending.readUInt32BE(0);
      if (length > 50_000_000) fail(DAMAGED);
      if (pending.length < 4 + length) return false;
      manifest = JSON.parse(pending.toString('utf8', 4, 4 + length));
      pending = pending.subarray(4 + length);
      if (manifest.format !== 'aprendecsharp-backup' || !Array.isArray(manifest.entries)) fail(FOREIGN);
      if (manifest.formatVersion !== FORMAT) fail(`Formato de copia ${manifest.formatVersion} no compatible con esta versión.`);
      // Ninguna entrada puede escribir fuera de la carpeta de trabajo.
      const safe = (name) => name === 'database.db' || (typeof name === 'string' && name.startsWith('files/')
        && !/[\\:\0]/.test(name) && name.split('/').every((s) => s && s !== '.' && s !== '..'));
      if (manifest.entries[0]?.path !== 'database.db' || !manifest.entries.every((e) => safe(e.path))) fail(DAMAGED);
      fs.mkdirSync(path.join(out, 'files'), { recursive: true });
      return true;
    }

    /** Reparte lo descifrado entre las entradas del manifiesto. */
    function consume() {
      if (!manifest && !parseManifest()) return;
      for (;;) {
        const entry = manifest.entries[index];
        if (!entry) {
          if (pending.length) fail(DAMAGED);
          return;
        }
        if (!open) {
          const target = path.join(out, ...entry.path.split('/'));
          fs.mkdirSync(path.dirname(target), { recursive: true });
          open = { fd: fs.openSync(target, 'wx'), left: entry.size, hash: crypto.createHash('sha256') };
        }
        const piece = pending.subarray(0, open.left);
        if (piece.length) {
          fs.writeSync(open.fd, piece);
          open.hash.update(piece);
          open.left -= piece.length;
          pending = pending.subarray(piece.length);
        }
        if (open.left > 0) return;
        fs.closeSync(open.fd);
        const digest = open.hash.digest('hex');
        open = null;
        if (digest !== entry.sha256) fail(`El contenido de "${entry.path}" no coincide con su huella: el archivo está dañado o fue alterado.`);
        index++;
      }
    }

    try {
      await pipeline(
        fs.createReadStream(source, { start: HEADER, end: size - TAG - 1 }), decipher, zlib.createGunzip(),
        async function sink(stream) {
          for await (const chunk of stream) {
            pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
            consume();
          }
        });
    } catch (error) {
      if (error.expected) throw error;
      fail(DAMAGED);
    } finally {
      if (open) fs.closeSync(open.fd);
    }
    if (!manifest || index !== manifest.entries.length) fail(DAMAGED);

    progress(80, 'Comprobando la base de datos');
    const info = inspect(path.join(out, 'database.db'));
    if (info.schemaVersion !== manifest.schemaVersion) fail(DAMAGED);
    const { entries, ...summary } = manifest;
    return { manifest: summary, fileNames: entries.slice(1, 201).map((e) => e.path.slice(6)) };
  }

  return data.op === 'pack' ? pack() : unpack();
}
