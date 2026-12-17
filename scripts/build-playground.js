// Publica el compilador para el navegador y lo copia a public/playground/_framework.
import { execFileSync } from 'node:child_process';
import { cpSync, rmSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const path = (relative) => fileURLToPath(new URL(relative, root));
const out = path('playground/bin/publish');

execFileSync('dotnet', ['publish', path('playground/Playground.csproj'), '-c', 'Release', '-o', out], { stdio: 'inherit' });

const source = `${out}/wwwroot/_framework`;
if (!existsSync(source)) throw new Error(`No se generó ${source}`);
const target = path('public/playground/_framework');
rmSync(target, { recursive: true, force: true });
cpSync(source, target, { recursive: true });
console.log('Ejecutor listo en public/playground/_framework');
