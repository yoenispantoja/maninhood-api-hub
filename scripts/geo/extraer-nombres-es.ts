// Extrae de `alternateNamesV2.zip` de GeoNames (CC BY 4.0) los nombres en español de las ciudades
// de cities15000 y de sus regiones (admin1), en .cache-datos/geo/nombres-es.json (gitignored, unos KB).
// El volcado completo se lee en flujo, sin descomprimirlo a disco; después puede borrarse: reconstruir
// el catálogo solo necesita el extracto.
// Elección por geonameid (determinista): nombre preferido > no abreviado > menor alternateNameId.
// Se descartan los coloquiales e históricos; nunca se traduce ni se inventa.
// Uso: node scripts/geo/extraer-nombres-es.ts
import { createInterface } from 'node:readline';
import { readFileSync, writeFileSync } from 'node:fs';
import { flujoEntradaZip, primerArchivoZip } from './zip.ts';

const ruta = (nombre: string) => new URL(`../../.cache-datos/geo/${nombre}`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

const ciudades = new Set(primerArchivoZip(ruta('cities15000.zip')).split('\n').filter(Boolean).map((l) => l.split('\t')[0] ?? ''));
// admin1CodesASCII: código (PAIS.ADM1), nombre, nombre ASCII, geonameid.
const regionPorId = new Map<string, string>();
for (const l of readFileSync(ruta('admin1CodesASCII.txt'), 'utf8').split('\n').filter(Boolean)) {
  const c = l.split('\t');
  if (c[3]) regionPorId.set(c[3], c[0] ?? '');
}

interface Candidato { nombre: string; preferido: boolean; corto: boolean; id: number }
const mejor = new Map<string, Candidato>();
const lineas = createInterface({ input: flujoEntradaZip(ruta('alternateNamesV2.zip'), 'alternateNamesV2.txt'), crlfDelay: Infinity });
// Columnas: id, geonameid, isolanguage, nombre, isPreferredName, isShortName, isColloquial, isHistoric, from, to.
for await (const linea of lineas) {
  const c = linea.split('\t');
  const geonameid = c[1] ?? '';
  if (c[2] !== 'es' || c[6] === '1' || c[7] === '1' || !c[3] || !(ciudades.has(geonameid) || regionPorId.has(geonameid))) continue;
  const nuevo: Candidato = { nombre: c[3], preferido: c[4] === '1', corto: c[5] === '1', id: Number(c[0]) };
  const actual = mejor.get(geonameid);
  const gana = !actual || Number(nuevo.preferido) - Number(actual.preferido) > 0 || (nuevo.preferido === actual.preferido && (Number(actual.corto) - Number(nuevo.corto) > 0 || (nuevo.corto === actual.corto && nuevo.id < actual.id)));
  if (gana) mejor.set(geonameid, nuevo);
}

const salida: { ciudades: Record<string, string>; regiones: Record<string, string> } = { ciudades: {}, regiones: {} };
for (const [id, c] of [...mejor].sort((a, b) => Number(a[0]) - Number(b[0]))) {
  const region = regionPorId.get(id);
  if (region) salida.regiones[region] = c.nombre;
  else salida.ciudades[id] = c.nombre;
}
writeFileSync(ruta('nombres-es.json'), JSON.stringify(salida));
process.stdout.write(`nombres en español: ${Object.keys(salida.ciudades).length} ciudades, ${Object.keys(salida.regiones).length} regiones\n`);
