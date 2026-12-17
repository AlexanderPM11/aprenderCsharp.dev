// Sesión y progreso: siempre vienen del servidor. El navegador no decide nada.
import { emptyState } from '../lib/progress.js';

let current = { user: null, progress: emptyState(), offline: false };
const listeners = new Set();

export async function api(path, body, method = body === undefined ? 'GET' : 'POST') {
  const response = await fetch(path, {
    method,
    headers: method === 'GET' ? {} : { 'content-type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
  });
  const data = await response.json().catch(() => ({ error: 'El servidor no respondió bien.' }));
  if (!response.ok) throw Object.assign(new Error(data.error), { status: response.status, data });
  return data;
}

// Un fallo en una parte de la página no debe dejar sin actualizar a las demás.
const notify = () => listeners.forEach((listener) => {
  try { listener(current); } catch (error) { console.error(error); }
});

export function setProgress(progress) {
  current = { ...current, progress: progress ?? emptyState() };
  notify();
}

export async function refresh() {
  try {
    const { user, progress } = await api('/api/me');
    current = { user, progress: progress ?? emptyState(), offline: false };
  } catch {
    current = { ...current, offline: true };
  }
  notify();
}

const ready = refresh();

/** Llama a listener con la sesión actual y cada vez que cambie. */
export function onSession(listener) {
  listeners.add(listener);
  ready.then(() => listener(current));
}

export const loginUrl = () => `/cuenta?volver=${encodeURIComponent(location.pathname)}`;
