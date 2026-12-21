// Carga en el KV LOCAL (nunca en staging ni producción) la última extracción de temporada de ZonaDeStrike para
// probar /v1/beisbol-cubano. Es una carga puntual desde el equipo: lee en SOLO LECTURA los archivos del repositorio
// de ZonaDeStrike y no llama a ninguna web. Los datos conservan su fecha REAL de extracción: el servicio los
// devuelve marcados como desactualizados (la serie no está en juego), nunca como si fueran de hoy.
// Uso: npm run beisbol:cargar-local [-- <carpeta data/season-runs de zonadestrike_stats>]
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { esquemaIngestaBeisbol, esquemaInstantaneaBeisbol, type ParteBeisbol } from '@maninhood/contratos';

const CARPETA_POR_DEFECTO = 'D:/xampp2/htdocs/zonadestrike/zonadestrike_stats/data/season-runs';
const carpeta = process.argv[2] ?? CARPETA_POR_DEFECTO;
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
      // Caducidad real (30 h tras la extracción): ya pasada, así que sale como desactualizado.
      fechaCaducidad: new Date(generado + 30 * HORA_MS).toISOString(),
      // Solo en local: se alarga el límite para poder servir la muestra antigua (en producción serían 14 días).
      fechaLimite: new Date(ahora + 30 * 24 * HORA_MS).toISOString(),
      esFixture: false,
      fuentes: [{ nombre: 'Federación Cubana de Béisbol (beisbolcubano.cu), recopilada por ZonaDeStrike', enlace: 'https://www.beisbolcubano.cu/', atribucion: 'Estadísticas de la Serie Nacional de Béisbol de Cuba: Federación Cubana de Béisbol (beisbolcubano.cu), recopiladas por ZonaDeStrike' }],
      datos,
    });
    const archivo = join(temporal, `${parte}.json`);
    writeFileSync(archivo, JSON.stringify(instantanea));
    // --local: escribe solo en el KV de desarrollo de .wrangler; sin esa bandera wrangler iría a la cuenta real.
    const r = spawnSync('npx', ['wrangler', 'kv', 'key', 'put', `datos:1:beisbol-cubano:${parte}`, '--binding', 'DATOS_KV', '--local', '--path', archivo], { cwd: api, shell: true, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`wrangler falló en «${parte}»: ${r.stderr}`);
    console.log(`KV local: ${parte} (${cuerpo.length} bytes, extraído ${generadoEn})`);
  }
} finally {
  rmSync(temporal, { recursive: true, force: true });
}
