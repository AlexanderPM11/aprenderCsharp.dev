// Arranca el servidor compilado sobre una carpeta temporal. Nunca toca data/ ni el puerto 4400.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../../', import.meta.url));

export async function startServer(port, env = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'curso-test-'));
  const database = join(folder, 'test.db');
  const child = spawn(process.execPath, ['dist/server/entry.mjs'], {
    cwd: root,
    env: {
      ...process.env, PORT: String(port), HOST: 'localhost', DATA_DIR: folder, DATABASE_PATH: database,
      QUIZ_COOLDOWN_SECONDS: '0', PUBLIC_URL: 'https://curso.example.com', ...env,
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let errors = '';
  child.stderr.on('data', (chunk) => { errors += chunk; });
  const base = `http://localhost:${port}`;

  async function stop() {
    if (child.exitCode === null) {
      const closed = new Promise((ok) => child.once('exit', ok));
      child.kill();
      await closed;
    }
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }

  const call = async (path, { body, cookie, method = body ? 'POST' : 'GET', headers = {} } = {}) => {
    const response = await fetch(base + path, {
      method,
      redirect: 'manual',
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
      body: typeof body === 'string' ? body : body && JSON.stringify(body),
    });
    const type = response.headers.get('content-type') ?? '';
    const data = type.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
    return {
      status: response.status, data, type,
      text: Buffer.isBuffer(data) ? data.toString() : '',
      cookie: response.headers.get('set-cookie'),
      location: response.headers.get('location'),
    };
  };

  for (let i = 0; i < 100; i++) {
    try {
      await fetch(`${base}/api/me`);
      return { base, folder, database, call, stop, errors: () => errors };
    } catch {
      await new Promise((ok) => setTimeout(ok, 100));
    }
  }
  await stop();
  throw new Error(`el servidor no arrancó (¿npm run build?) ${errors}`);
}
