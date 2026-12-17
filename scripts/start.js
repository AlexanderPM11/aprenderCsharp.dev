// Arranca el servidor compilado y lo despierta: así las tareas programadas empiezan
// aunque todavía no haya llegado ninguna visita.
await import('../dist/server/entry.mjs');

const host = !process.env.HOST || ['0.0.0.0', '::'].includes(process.env.HOST) ? 'localhost' : process.env.HOST;
const url = `http://${host}:${process.env.PORT ?? 4400}/api/me`;
for (let attempt = 0; attempt < 50; attempt++) {
  try {
    await fetch(url);
    break;
  } catch {
    await new Promise((ok) => setTimeout(ok, 200));
  }
}