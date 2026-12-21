// Copia a la KV LOCAL las instantáneas de servicio que hay en staging, para probar en local con datos
// reales. Solo LEE de staging (1 listado + 1 lectura por lotes; nunca escribe ni bucles de listados) y
// solo escribe en local. No copia datos geográficos (ciudades, códigos postales, huellas), ni claves,
// ni nada de la administración. Uso: npm run datos:sincronizar
// Devuelve código 0 y un mensaje claro si no hay conexión: el entorno local sigue funcionando.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const raiz = new URL('..', import.meta.url);
const ruta = (relativa: string) => new URL(relativa, raiz).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const entorno = { ...process.env, WRANGLER_SEND_METRICS: 'false' };
// Se ejecuta el binario de Wrangler con Node directamente: sin shell, así los argumentos con espacios llegan intactos.
const binWrangler = ruta('../../node_modules/wrangler/bin/wrangler.js');
const wrangler = (args: string[]) => execFileSync(process.execPath, [binWrangler, ...args], { cwd: ruta('.'), env: entorno, encoding: 'utf8', timeout: 120_000, maxBuffer: 64 * 1024 * 1024 });

/** Servicios cuyas instantáneas se copian. Los geográficos y el manifiesto del catálogo quedan fuera. */
const SERVICIOS = ['apagones', 'divisas', 'efemerides', 'noticias', 'tiempo'];
/** Claves locales de la semilla antigua (ficticias) que deben desaparecer. */
const FIXTURES_LOCALES = ['datos:1:efemerides:07-22', 'datos:1:divisas:internacional'];

export async function sincronizar(): Promise<boolean> {
  const tmp = ruta('.wrangler/tmp');
  mkdirSync(tmp, { recursive: true });
  try {
    // 1. Un único listado de claves de datos de staging (lectura).
    const listado = JSON.parse(wrangler(['kv', 'key', 'list', '--binding', 'DATOS_KV', '--env', 'staging', '--remote', '--prefix', 'datos:1:'])) as { name: string }[];
    const claves = listado.map((k) => k.name).filter((n) => SERVICIOS.includes(n.split(':')[2] ?? ''));
    if (claves.length === 0) throw new Error('staging no devolvió instantáneas de servicio');

    // 2. Lectura por lotes de esas claves (lectura).
    writeFileSync(`${tmp}/claves-staging.json`, JSON.stringify(claves));
    const leidas = JSON.parse(wrangler(['kv', 'bulk', 'get', `${tmp}/claves-staging.json`, '--binding', 'DATOS_KV', '--env', 'staging', '--remote'])) as Record<string, unknown>;
    const entradas = claves.flatMap((k) => (leidas[k] == null ? [] : [{ key: k, value: typeof leidas[k] === 'string' ? (leidas[k] as string) : JSON.stringify(leidas[k]) }]));
    if (entradas.length === 0) throw new Error('la lectura por lotes no devolvió valores');

    // 3. Escritura SOLO local: instantáneas reales y retirada de las ficticias.
    writeFileSync(`${tmp}/instantaneas-local.json`, JSON.stringify(entradas));
    wrangler(['kv', 'bulk', 'put', `${tmp}/instantaneas-local.json`, '--binding', 'DATOS_KV', '--local']);
    writeFileSync(`${tmp}/fixtures-local.json`, JSON.stringify(FIXTURES_LOCALES));
    wrangler(['kv', 'bulk', 'delete', `${tmp}/fixtures-local.json`, '--binding', 'DATOS_KV', '--local', '--force']);

    // 4. Ciclo de vida: las fichas locales quedan como las de staging (lectura de D1 remota).
    const fichas = JSON.parse(wrangler(['d1', 'execute', 'REGISTRO_D1', '--env', 'staging', '--remote', '--json', '--command', "SELECT id, ciclo, visibilidad, datos_prueba FROM fichas_servicio WHERE id IN ('efemerides','divisas','noticias','tiempo','apagones')"])) as { results: { id: string; ciclo: string; visibilidad: string; datos_prueba: number }[] }[];
    const sql = (fichas[0]?.results ?? []).map((f) => `UPDATE fichas_servicio SET ciclo = '${f.ciclo}', visibilidad = '${f.visibilidad}', datos_prueba = ${f.datos_prueba} WHERE id = '${f.id}';`).join('\n');
    if (sql) {
      writeFileSync(`${tmp}/ciclo-local.sql`, sql);
      wrangler(['d1', 'execute', 'REGISTRO_D1', '--local', '--file', `${tmp}/ciclo-local.sql`]);
    }
    console.warn(`Datos reales sincronizados desde staging: ${entradas.length} instantáneas (${[...new Set(entradas.map((e) => e.key.split(':')[2]))].join(', ')}); fichas locales con el ciclo de staging.`);
    return true;
  } catch (e) {
    const motivo = e instanceof Error ? e.message.split('\n')[0] : String(e);
    console.warn(`No se pudieron sincronizar los datos reales (${motivo}). El entorno local sigue con lo que ya tuviera; reintenta con «npm run datos:sincronizar» cuando haya conexión y sesión de Wrangler.`);
    return false;
  }
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/')}`) {
  await sincronizar();
}
