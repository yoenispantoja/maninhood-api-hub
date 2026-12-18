// Empaqueta los widgets en dist/v1.js (IIFE, sin dependencias) y comprueba el
// objetivo de tamaño de 08-WIDGETS (< 30 KiB gzip). Con --servir levanta
// http://127.0.0.1:8080 con las páginas de ejemplo (origen autorizado por la semilla).
import { build, context } from 'esbuild';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const LIMITE_GZIP = 30 * 1024;
const raiz = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const opciones = {
  entryPoints: [`${raiz}src/index.ts`],
  outfile: process.env['MH_SALIDA'] ?? `${raiz}dist/v1.js`,
  bundle: true,
  minify: true,
  format: 'iife' as const,
  target: 'es2022',
  legalComments: 'none' as const,
  // URL fija de la API; cambiarla es una decisión revisada, nunca un atributo del integrador.
  define: { URL_API: JSON.stringify(process.env['MH_URL_API'] ?? 'http://127.0.0.1:8787') },
};

if (process.argv.includes('--servir')) {
  const ctx = await context(opciones);
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: raiz, host: '127.0.0.1', port: 8080 });
  console.warn(`Ejemplos en http://127.0.0.1:${port}/ejemplos/`);
} else {
  await build(opciones);
  const tamano = gzipSync(readFileSync(opciones.outfile)).byteLength;
  console.warn(`dist/v1.js: ${(tamano / 1024).toFixed(1)} KiB gzip`);
  if (tamano > LIMITE_GZIP) throw new Error('El widget supera 30 KiB gzip');
}
