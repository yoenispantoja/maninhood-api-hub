// Prepara los datos de /v1/codigos-postales para KV (.cache-datos/kv/codigos-postales.json, gitignored):
//   · códigos postales de GeoNames (https://download.geonames.org/export/zip/, CC BY 4.0) de los países
//     iniciales, una clave por país y prefijo de 2 caracteres (`datos:1:codigos-postales:ES:28`) para que
//     una petición solo lea la parte que necesita.
// Lee solo de .cache-datos/geo (gitignored); ninguna petición pública usa esta fuente.
// Uso: node scripts/geo/construir-codigos-postales.ts   (requiere {PAIS}.zip en .cache-datos/geo)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

const cache = (nombre: string) => new URL(`../../.cache-datos/geo/${nombre}`, import.meta.url);
const salida = new URL('../../.cache-datos/kv/', import.meta.url);
// Debe coincidir con paisesCodigosPostales de paquetes/contratos/src/servicios/codigos-postales.ts.
const PAISES = ['AR', 'CO', 'ES', 'MX', 'US', 'UY'];

/** Extrae del .zip (método deflate) el archivo `nombre`, recorriendo el directorio central. */
function archivoZip(zip: Buffer, nombre: string): string {
  const fin = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let central = zip.readUInt32LE(fin + 16);
  for (let n = zip.readUInt16LE(fin + 10); n > 0; n--) {
    const largo = zip.readUInt16LE(central + 28);
    const entrada = zip.toString('utf8', central + 46, central + 46 + largo);
    if (entrada === nombre) {
      const tamano = zip.readUInt32LE(central + 20);
      const local = zip.readUInt32LE(central + 42);
      const datos = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      return inflateRawSync(zip.subarray(datos, datos + tamano)).toString('utf8');
    }
    central += 46 + largo + zip.readUInt16LE(central + 30) + zip.readUInt16LE(central + 32);
  }
  throw new Error(`${nombre} no está en el zip`);
}

// Fila: [codigo, lugar, region, subregion, latitud, longitud]
type Fila = [string, string, string, string, number, number];
const lote: { key: string; value: string }[] = [];
let total = 0;
for (const pais of PAISES) {
  const particiones = new Map<string, Map<string, Fila>>();
  for (const linea of archivoZip(readFileSync(cache(`${pais}.zip`)), `${pais}.txt`).split('\n').filter(Boolean)) {
    const c = linea.split('\t');
    const codigo = (c[1] ?? '').trim().toUpperCase();
    if (c[0] !== pais || codigo.length < 2) continue;
    const fila: Fila = [codigo, c[2] ?? '', c[3] ?? '', c[5] ?? '', Number(Number(c[9]).toFixed(4)), Number(Number(c[10]).toFixed(4))];
    const prefijo = codigo.slice(0, 2);
    // Sin duplicados exactos (mismo código y lugar).
    particiones.set(prefijo, (particiones.get(prefijo) ?? new Map()).set(`${codigo}|${fila[1]}`, fila));
  }
  for (const [prefijo, filas] of [...particiones].sort((a, b) => a[0].localeCompare(b[0]))) {
    const ordenadas = [...filas.values()].sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
    total += ordenadas.length;
    lote.push({ key: `datos:1:codigos-postales:${pais}:${prefijo}`, value: JSON.stringify(ordenadas) });
  }
}
mkdirSync(salida, { recursive: true });
writeFileSync(new URL('codigos-postales.json', salida), JSON.stringify(lote));
process.stdout.write(`países ${PAISES.length}, claves ${lote.length}, códigos ${total}\n`);
