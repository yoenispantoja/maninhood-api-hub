// Prepara el calendario completo de efemérides (366 días) con todas las listas:
// Wikipedia en español (`all`), contrastada con la edición inglesa, más los hechos
// de Cuba de datos/efemerides/cuba.json.
// Escribe una clave por mes en .cache-datos/kv/efemerides-meses.json (12 escrituras de KV
// en lugar de 366), que se cargan con `npm run geo:cargar-kv` en aplicaciones/api.
// Es una carga puntual desde el equipo: ni la API ni el cron la ejecutan. Es reanudable:
// los días ya descargados quedan en .cache-datos/efemerides/listas.json.
// Uso: node scripts/efemerides/construir-anio.ts (con --rehacer descarta lo descargado y empieza de nuevo)
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import type { Efemeride } from '../../paquetes/contratos/src/servicios/efemerides.ts';
import type { FilaCuba } from '../../aplicaciones/recolectores/src/colectores/efemerides.ts';

const ruta = (relativa: string) => fileURLToPath(new URL(`../../${relativa}`, import.meta.url));
const AGENTE = 'ManinHoodApiHub/0.2 (recolector de datos publicos; +https://maninhood-api-hub.pages.dev)';
const API = 'https://api.wikimedia.org/feed/v1/wikipedia';
const PAUSA_MS = 250;
const DIA_MS = 86_400_000;

// El colector usa imports con extensión .js: se empaqueta en memoria para reutilizar su lógica sin duplicarla.
const paquete = await build({ entryPoints: [ruta('aplicaciones/recolectores/src/colectores/efemerides.ts')], bundle: true, write: false, format: 'esm', platform: 'node' });
const modulo = `data:text/javascript;base64,${Buffer.from(paquete.outputFiles.at(0)?.contents ?? new Uint8Array()).toString('base64')}`;
const { construirDia, cubaRecientes, deBaseCuba } = (await import(modulo)) as typeof import('../../aplicaciones/recolectores/src/colectores/efemerides.ts');

const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function leer(idioma: string, dia: string): Promise<unknown> {
  for (let intento = 0; ; intento++) {
    const r = await fetch(`${API}/${idioma}/onthisday/all/${dia}`, { headers: { 'User-Agent': AGENTE, Accept: 'application/json' }, signal: AbortSignal.timeout(90_000) });
    if (r.ok) return r.json();
    if (intento === 3 || (r.status !== 429 && r.status < 500)) throw new Error(`HTTP ${r.status}`);
    await r.body?.cancel();
    await pausa(Math.max(Number(r.headers.get('retry-after')) || 0, 5 * (intento + 1)) * 1000);
  }
}

mkdirSync(ruta('.cache-datos/efemerides'), { recursive: true });
mkdirSync(ruta('.cache-datos/kv'), { recursive: true });
const archivoDias = ruta('.cache-datos/efemerides/listas.json');
const dias: Record<string, Efemeride[]> = !process.argv.includes('--rehacer') && existsSync(archivoDias) ? JSON.parse(readFileSync(archivoDias, 'utf8')) : {};
const guardar = () => writeFileSync(archivoDias, JSON.stringify(dias));
const ahora = new Date();
const fallidos: string[] = [];

const cola = Array.from({ length: 366 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(5, 10)).filter((d) => !dias[d]);
async function trabajar(): Promise<void> {
  for (let clave = cola.shift(); clave; clave = cola.shift()) {
    try {
      const [es, en] = await Promise.all([leer('es', clave.replace('-', '/')), leer('en', clave.replace('-', '/'))]);
      dias[clave] = [...construirDia(es, en, ahora.getUTCFullYear()), ...cubaRecientes(es, ahora.getUTCFullYear())];
      guardar();
    } catch (error) {
      fallidos.push(`${clave}: ${(error as Error).message}`);
    }
    await pausa(PAUSA_MS);
  }
}
// Tres días a la vez como mucho: cortés con Wikimedia y suficiente para acabar en minutos.
await Promise.all([trabajar(), trabajar(), trabajar()]);
guardar();

const { eventos: baseCuba } = JSON.parse(readFileSync(ruta('datos/efemerides/cuba.json'), 'utf8')) as { eventos: FilaCuba[] };
const dos = (n: number) => String(n).padStart(2, '0');
/** Las listas de Wikipedia del día más los hechos de Cuba, propios y recientes, del año más reciente al más antiguo. */
function completar(clave: string, deWikipedia: Efemeride[]): Efemeride[] {
  const propios = baseCuba.filter((f) => `${dos(f.mes)}-${dos(f.dia)}` === clave).map((f) => deBaseCuba(f, deWikipedia));
  const cuba = [...deWikipedia.filter((e) => e.tipo === 'cuba'), ...propios].sort((a, b) => b.anio - a.anio);
  return [...deWikipedia.filter((e) => e.tipo !== 'cuba'), ...cuba];
}

const fuentes = [
  { nombre: 'Wikipedia en español · Un día como hoy', enlace: 'https://es.wikipedia.org/', atribucion: 'Texto de Wikipedia, disponible bajo CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/)' },
  { nombre: 'Wikipedia en inglés · On this day (solo contraste)', enlace: 'https://en.wikipedia.org/', atribucion: 'Contraste con Wikipedia en inglés, CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/); su texto no se publica' },
  { nombre: 'ManinHood · Efemérides de Cuba (solo tipo=cuba)', enlace: 'https://maninhood-api-hub.pages.dev/fuentes', atribucion: 'Redacción propia de ManinHood a partir de una base de datos de efemérides de 2021' },
];
const lote = Array.from({ length: 12 }, (_, m) => String(m + 1).padStart(2, '0')).map((mes) => {
  const delMes = Object.fromEntries(Object.entries(dias).filter(([d]) => d.startsWith(`${mes}-`)).map(([d, datos]) => [d.slice(3), completar(d, datos)]));
  const huella = createHash('sha256').update(JSON.stringify(delMes)).digest('hex').slice(0, 12);
  return {
    key: `datos:1:efemerides:mes-${mes}`,
    // Un aniversario no caduca en semanas: vigencia de 400 días y límite de 800.
    value: JSON.stringify({
      version: 1, servicio: 'efemerides', segmento: `mes-${mes}`, versionDatos: `efemerides-${huella}`,
      fechaActualizacion: ahora.toISOString(), fechaCaducidad: new Date(+ahora + 400 * DIA_MS).toISOString(), fechaLimite: new Date(+ahora + 800 * DIA_MS).toISOString(),
      esFixture: false, fuentes, dias: delMes,
    }),
  };
});
writeFileSync(ruta('.cache-datos/kv/efemerides-meses.json'), JSON.stringify(lote));
const todas = Object.entries(dias).flatMap(([d, datos]) => completar(d, datos));
const porTipo = Object.fromEntries([...new Set(todas.map((e) => e.tipo))].map((t) => [t, todas.filter((e) => e.tipo === t).length]));
const recientes = Object.values(dias).flat().filter((e) => e.tipo === 'cuba').length;
const mayor = Math.round(Math.max(...lote.map((l) => Buffer.byteLength(l.value))) / 1024);
process.stdout.write(`${Object.keys(dias).length} de 366 días; mayor clave ${mayor} KB.\n${JSON.stringify(porTipo)}; Cuba añadidas desde Wikipedia (2021 en adelante): ${recientes}.\n${fallidos.join('\n')}\n`);
