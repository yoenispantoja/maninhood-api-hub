// Genera aplicaciones/api/src/servicios/datos/zonas-hora.json para /v1/hora:
//   · zonas IANA con su país (zone.tab, dominio público) y su nombre en español (CLDR, licencia Unicode);
//   · ciudades principales (GeoNames cities15000, CC BY 4.0) para resolver `ciudad=` sin consultar a nadie.
// Lee solo de .cache-datos/geo (gitignored); ninguna petición pública usa estas fuentes.
// Uso: node scripts/geo/construir-zonas.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

const cache = (nombre: string) => new URL(`../../.cache-datos/geo/${nombre}`, import.meta.url);
const salida = new URL('../../aplicaciones/api/src/servicios/datos/zonas-hora.json', import.meta.url);
const CIUDADES_MAXIMAS = 2500;

/** Extrae el primer archivo de un .zip (método deflate) leyendo el directorio central. */
function primerArchivoZip(zip: Buffer): string {
  const fin = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const central = zip.readUInt32LE(fin + 16);
  const tamano = zip.readUInt32LE(central + 20);
  const local = zip.readUInt32LE(central + 42);
  const datos = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
  return inflateRawSync(zip.subarray(datos, datos + tamano)).toString('utf8');
}

const territorios = JSON.parse(readFileSync(cache('territories.json'), 'utf8')).main.es.localeDisplayNames.territories as Record<string, string>;
const cldr = JSON.parse(readFileSync(cache('timeZoneNames.json'), 'utf8')).main.es.dates.timeZoneNames.zone as Record<string, Record<string, { exemplarCity?: string } | undefined>>;

const zonas: [string, string, string][] = [];
for (const linea of readFileSync(cache('zone.tab'), 'utf8').split('\n')) {
  if (!linea || linea.startsWith('#')) continue;
  const [pais, , id] = linea.split('\t');
  if (!pais || !id) continue;
  const [region, ...resto] = id.split('/');
  const ultimo = resto.at(-1) ?? '';
  const exacto = resto.length === 1 ? cldr[region ?? '']?.[ultimo]?.exemplarCity : undefined;
  zonas.push([id, exacto ?? ultimo.replaceAll('_', ' '), pais]);
}
zonas.push(['UTC', 'Tiempo universal coordinado', '']);
zonas.sort((a, b) => a[0].localeCompare(b[0]));

const paises = Object.fromEntries(
  [...new Set(zonas.map((z) => z[2]).filter(Boolean))].sort().map((c) => [c, territorios[c] ?? c]),
);

// Ciudades más pobladas y todas las capitales, con su zona.
const filas = primerArchivoZip(readFileSync(cache('cities15000.zip'))).split('\n').filter(Boolean).map((l) => l.split('\t'));
const candidatas = filas
  .map((c) => ({ nombre: c[1] ?? '', pais: c[8] ?? '', zona: c[17] ?? '', poblacion: Number(c[14]), capital: c[7] === 'PPLC' }))
  .filter((c) => c.zona)
  .sort((a, b) => b.poblacion - a.poblacion);
const elegidas = candidatas.filter((c, i) => i < CIUDADES_MAXIMAS || c.capital);
// Nombres en español de las ciudades más buscadas (GeoNames las da en el nombre local o en inglés).
const nombresEs: Record<string, string> = {
  Havana: 'La Habana', 'New York City': 'Nueva York', London: 'Londres', Moscow: 'Moscú', Beijing: 'Pekín', Cairo: 'El Cairo',
  Rome: 'Roma', Lisbon: 'Lisboa', Brussels: 'Bruselas', Vienna: 'Viena', Prague: 'Praga', Warsaw: 'Varsovia', Athens: 'Atenas',
  Cologne: 'Colonia', Munich: 'Múnich', Geneva: 'Ginebra', Zurich: 'Zúrich', Copenhagen: 'Copenhague', Moskva: 'Moscú',
  Mexico: 'Ciudad de México', 'Mexico City': 'Ciudad de México', Panama: 'Ciudad de Panamá', Kiev: 'Kiev', Kyiv: 'Kiev',
  Tokyo: 'Tokio', Seoul: 'Seúl', 'Saint Petersburg': 'San Petersburgo', Florence: 'Florencia', Venice: 'Venecia', Milan: 'Milán', Naples: 'Nápoles',
  Seville: 'Sevilla', Edinburgh: 'Edimburgo', Marseille: 'Marsella', Lyon: 'Lyon', Cordoba: 'Córdoba', 'Santiago de Cuba': 'Santiago de Cuba',
  Washington: 'Washington D. C.', 'Washington, D.C.': 'Washington D. C.', 'Los Angeles': 'Los Ángeles', 'Saint Petersburg ': 'San Petersburgo',
};
const ciudades = elegidas.map((c): [string, string, string] => [nombresEs[c.nombre] ?? c.nombre, c.pais, c.zona]);
const alias = Object.fromEntries(Object.entries(nombresEs).filter(([en, es]) => en !== es && ciudades.some((c) => c[0] === es)));

writeFileSync(salida, JSON.stringify({ zonas, paises, ciudades, alias }));
process.stdout.write(`zonas ${zonas.length}, países ${Object.keys(paises).length}, ciudades ${ciudades.length}\n`);
