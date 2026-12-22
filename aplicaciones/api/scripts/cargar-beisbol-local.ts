// Carga en el KV local (o en staging con --staging) la última extracción de temporada de ZonaDeStrike para
// /v1/beisbol-cubano. Es una carga puntual desde el equipo: lee en SOLO LECTURA los archivos del repositorio
// de ZonaDeStrike y no llama a ninguna web. Los datos conservan su fecha REAL de extracción: el servicio los
// devuelve marcados como desactualizados (la serie no está en juego), nunca como si fueran de hoy.
// --temporada-cerrada: la Serie Nacional terminó y esa extracción es la definitiva, así que vale hasta la próxima
// temporada (180 días) y no se marca como desactualizada. Sin la bandera se conserva la caducidad real (30 h).
// Uso: npm run beisbol:cargar-local [-- [--staging] [--temporada-cerrada] <carpeta data/season-runs>]
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { esquemaIngestaBeisbol, esquemaInstantaneaBeisbol, type ParteBeisbol } from '@maninhood/contratos';

const CARPETA_POR_DEFECTO = 'D:/xampp2/htdocs/zonadestrike/zonadestrike_stats/data/season-runs';
const argumentos = process.argv.slice(2);
const enStaging = argumentos.includes('--staging');
const temporadaCerrada = argumentos.includes('--temporada-cerrada');
const carpeta = argumentos.find((a) => !a.startsWith('--')) ?? CARPETA_POR_DEFECTO;
const VIGENCIA_TEMPORADA_CERRADA_MS = 180 * 24 * 3_600_000;
const HORA_MS = 3_600_000;

// El script que copiará ZonaDeStrike es la fuente de verdad de la reducción: aquí se reutiliza tal cual.
// @ts-expect-error módulo .mjs sin declaraciones
const { construirPartes } = (await import('../../../documentacion/fuentes/beisbol-cubano/publicar-en-el-hub.mjs')) as {
  construirPartes(temporada: unknown, standings: unknown): { parte: ParteBeisbol; cuerpo: string }[];
};
const leerJson = (nombre: string) => JSON.parse(readFileSync(join(carpeta, nombre), 'utf8')) as unknown;
const partes = construirPartes(leerJson('latest.json'), (() => { try { return leerJson('standings-latest.json'); } catch { return null; } })());

const ahora = Date.now();
const temporal = mkdtempSync(join(tmpdir(), 'beisbol-'));
const api = join(import.meta.dirname, '..');
try {
  for (const { parte, cuerpo } of partes) {
    const { generadoEn, datos } = esquemaIngestaBeisbol(parte).parse(JSON.parse(cuerpo));
    const generado = Date.parse(generadoEn);
    const instantanea = esquemaInstantaneaBeisbol[parte].parse({
      version: 1,
      servicio: 'beisbol-cubano',
      segmento: parte,
      versionDatos: `beisbol-cubano-${parte}-${createHash('sha256').update(JSON.stringify(datos)).digest('hex').slice(0, 16)}`,
      fechaActualizacion: generadoEn,
      fechaCaducidad: new Date(temporadaCerrada ? ahora + VIGENCIA_TEMPORADA_CERRADA_MS : generado + 30 * HORA_MS).toISOString(),
      fechaLimite: new Date(ahora + (temporadaCerrada ? VIGENCIA_TEMPORADA_CERRADA_MS : 30 * 24 * HORA_MS)).toISOString(),
      esFixture: false,
      fuentes: [{ nombre: 'Federación Cubana de Béisbol (beisbolcubano.cu), recopilada por ZonaDeStrike', enlace: 'https://www.beisbolcubano.cu/', atribucion: 'Estadísticas de la Serie Nacional de Béisbol de Cuba: Federación Cubana de Béisbol (beisbolcubano.cu), recopiladas por ZonaDeStrike' }],
      datos,
    });
    const archivo = join(temporal, `${parte}.json`);
    writeFileSync(archivo, JSON.stringify(instantanea));
    // Destino explícito: el KV de desarrollo (--local) o el de staging; nunca el de producción.
    const destino = enStaging ? ['--env', 'staging', '--remote'] : ['--local'];
    const r = spawnSync('npx', ['wrangler', 'kv', 'key', 'put', `datos:1:beisbol-cubano:${parte}`, '--binding', 'DATOS_KV', ...destino, '--path', archivo], { cwd: api, shell: true, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`wrangler falló en «${parte}»: ${r.stderr}`);
    console.log(`KV ${enStaging ? 'staging' : 'local'}: ${parte} (${cuerpo.length} bytes, extraído ${generadoEn})`);
  }
} finally {
  rmSync(temporal, { recursive: true, force: true });
}
