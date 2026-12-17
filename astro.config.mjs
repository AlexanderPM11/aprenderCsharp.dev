import { defineConfig } from 'astro/config';
import node from '@astrojs/node';

export default defineConfig({
  // Las páginas siguen siendo estáticas; solo la API y la verificación usan el servidor.
  adapter: node({ mode: 'standalone' }),
  devToolbar: { enabled: false },
  // 4321 (el de Astro por defecto) está ocupado en este equipo por otro proyecto.
  server: { port: 4400 },
});
