// Prepara los datos de /v1/ciudades para KV (.cache-datos/kv/ciudades.json, gitignored):
//   · ciudades de GeoNames con ≥ 15 000 habitantes (cities15000, CC BY 4.0), una clave por país
//     para que una petición solo lea y analice el JSON de su país;
//   · región = nombre de admin1 (admin1CodesASCII.txt de GeoNames; si falta, el código);
//   · clave indice-100k: las ciudades de ≥ 100 000 habitantes de todos los países, para `q` sin `pais`.
// Lee solo de .cache-datos/geo (gitignored); ninguna petición pública usa estas fuentes.
// Uso: node scripts/geo/construir-ciudades.ts
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

const cache = (nombre: string) => new URL(`../../.cache-datos/geo/${nombre}`, import.meta.url);
const salida = new URL('../../.cache-datos/kv/', import.meta.url);
const POBLACION_INDICE = 100_000;

/** Extrae el primer archivo de un .zip (método deflate) leyendo el directorio central. */
function primerArchivoZip(zip: Buffer): string {
  const fin = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const central = zip.readUInt32LE(fin + 16);
  const tamano = zip.readUInt32LE(central + 20);
  const local = zip.readUInt32LE(central + 42);
  const datos = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
  return inflateRawSync(zip.subarray(datos, datos + tamano)).toString('utf8');
}

const regiones = new Map(
  readFileSync(cache('admin1CodesASCII.txt'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split('\t'))
    .map((c) => [c[0] ?? '', c[1] ?? ''] as const),
);

// Fila (nombreAscii vacío si coincide con nombre; coordenadas a 4 decimales ≈ 11 m): [id, nombre, nombreAscii, region, latitud, longitud, poblacion, zonaHoraria, esCapital (0/1)]
type Fila = [number, string, string, string, number, number, number, string, 0 | 1];
const porPais = new Map<string, Fila[]>();
for (const linea of primerArchivoZip(readFileSync(cache('cities15000.zip'))).split('\n').filter(Boolean)) {
  const c = linea.split('\t');
  const pais = c[8] ?? '';
  const admin1 = c[10] ?? '';
  if (!pais || !c[17]) continue;
  const fila: Fila = [Number(c[0]), c[1] ?? '', c[2] === c[1] ? '' : (c[2] ?? ''), regiones.get(`${pais}.${admin1}`) ?? admin1, Number(Number(c[4]).toFixed(4)), Number(Number(c[5]).toFixed(4)), Number(c[14]), c[17], c[7] === 'PPLC' ? 1 : 0];
  porPais.set(pais, [...(porPais.get(pais) ?? []), fila]);
}

// Lote para KV: una clave por país y otra con el índice. Se carga con
// `npm run geo:cargar-kv` (aplicaciones/api); nada de esto entra en el bundle del Worker.
const lote: { key: string; value: string }[] = [];
const indice: [...Fila, string][] = [];
for (const [pais, filas] of [...porPais].sort((a, b) => a[0].localeCompare(b[0]))) {
  // Más pobladas primero: es el orden de las páginas.
  filas.sort((a, b) => b[6] - a[6] || a[0] - b[0]);
  lote.push({ key: `datos:1:ciudades:${pais}`, value: JSON.stringify(filas) });
  indice.push(...filas.filter((f) => f[6] >= POBLACION_INDICE).map((f): [...Fila, string] => [...f, pais]));
}
indice.sort((a, b) => b[6] - a[6] || a[0] - b[0]);
lote.push({ key: 'datos:1:ciudades:indice-100k', value: JSON.stringify(indice) });
mkdirSync(salida, { recursive: true });
writeFileSync(new URL('ciudades.json', salida), JSON.stringify(lote));
process.stdout.write(`países ${porPais.size}, ciudades ${[...porPais.values()].reduce((n, f) => n + f.length, 0)}, índice ${indice.length}\n`);
