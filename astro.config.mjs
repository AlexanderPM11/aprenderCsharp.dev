import { defineConfig } from 'astro/config';

export default defineConfig({
  devToolbar: { enabled: false },
  // 4321 (el de Astro por defecto) está ocupado en este equipo por otro proyecto.
  server: { port: 4400 },
});
