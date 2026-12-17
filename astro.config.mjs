import { defineConfig } from 'astro/config';
import node from '@astrojs/node';

export default defineConfig({
  // El contenido vive en la base de datos: las páginas se generan en el servidor.
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  devToolbar: { enabled: false },
  // 4321 (el de Astro por defecto) está ocupado en este equipo por otro proyecto.
  server: { port: 4400 },
});