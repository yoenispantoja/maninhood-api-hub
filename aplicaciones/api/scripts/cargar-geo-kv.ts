// Carga en KV los catálogos geográficos (ciudades, códigos postales…) preparados por
// scripts/geo/construir-*.ts en .cache-datos/kv/*.json (arrays de {key, value}).
// Solo escribe las claves cuyo contenido cambió: guarda una huella SHA-256 por clave en
// `datos:1:geo:huellas`, de modo que repetir la carga no gasta escrituras (Free: 1 000/día).
// Uso: npm run geo:cargar-kv                 → KV local de Wrangler (por defecto).
//      npm run geo:cargar-kv -- --staging    → KV de staging (REMOTO: requiere autorización de Yoenis).
//      --maximo N                            → escribe como mucho N claves (repartir la carga
//                                              en varios días: tope de 250 escrituras/día en 09-COSTES).
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const raiz = new URL('..', import.meta.url);
const ruta = (relativa: string) => new URL(relativa, raiz).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const lotes = ruta('../../.cache-datos/kv/');
const staging = process.argv.includes('--staging');
const destino = staging ? '--env staging --remote' : '--local';
const wrangler = (args: string) =>
  execSync(`npx wrangler ${args}`, { cwd: ruta('.'), encoding: 'utf8', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'inherit'] });
const CLAVE_HUELLAS = 'datos:1:geo:huellas';

if (!existsSync(lotes)) throw new Error('No hay datos preparados: ejecuta antes los scripts de scripts/geo/construir-*.ts');
const entradas = readdirSync(lotes)
  .filter((f) => f.endsWith('.json') && !f.startsWith('~'))
  .flatMap((f) => JSON.parse(readFileSync(`${lotes}${f}`, 'utf8')) as { key: string; value: string }[]);

let huellas: Record<string, string> = {};
try {
  huellas = JSON.parse(wrangler(`kv key get ${CLAVE_HUELLAS} --binding DATOS_KV ${destino} --text`)) as Record<string, string>;
} catch {
  // Primera carga: aún no hay huellas.
}
const sha = (texto: string) => createHash('sha256').update(texto).digest('hex');
const indiceMaximo = process.argv.indexOf('--maximo');
const maximo = indiceMaximo > 0 ? Number(process.argv[indiceMaximo + 1]) : Infinity;
if (!(maximo > 0)) throw new Error('--maximo necesita un número positivo');
const pendientes = entradas.filter((e) => huellas[e.key] !== sha(e.value));
const cambiadas = pendientes.slice(0, maximo);
process.stdout.write(`${entradas.length} claves, ${pendientes.length} con cambios, se escriben ${cambiadas.length} (${staging ? 'STAGING' : 'local'}).\n`);
if (cambiadas.length === 0) process.exit(0);

// Lote en .cache-datos (disco de datos), no en el temporal del sistema.
const archivo = `${lotes}~lote-kv.json`;
writeFileSync(archivo, JSON.stringify(cambiadas));
wrangler(`kv bulk put "${archivo}" --binding DATOS_KV ${destino}`);
const nuevas = { ...huellas, ...Object.fromEntries(cambiadas.map((e) => [e.key, sha(e.value)])) };
writeFileSync(archivo, JSON.stringify([{ key: CLAVE_HUELLAS, value: JSON.stringify(nuevas) }]));
wrangler(`kv bulk put "${archivo}" --binding DATOS_KV ${destino}`);
process.stdout.write('Carga completada.\n');
