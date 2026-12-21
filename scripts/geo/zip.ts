// Lectura mínima de .zip (método deflate, sin zip64) para los volcados de GeoNames.
import { createReadStream, openSync, readSync, closeSync, statSync, readFileSync } from 'node:fs';
import { createInflateRaw, inflateRawSync } from 'node:zlib';
import type { Readable } from 'node:stream';

interface Entrada { nombre: string; tamano: number; datos: number }

/** Directorio central del zip: nombre, tamaño comprimido y posición de los datos de cada entrada. */
function entradas(archivo: string): Entrada[] {
  const tam = statSync(archivo).size;
  const cola = Buffer.alloc(Math.min(tam, 65_557));
  const fd = openSync(archivo, 'r');
  try {
    readSync(fd, cola, 0, cola.length, tam - cola.length);
    const fin = cola.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    const total = cola.readUInt16LE(fin + 10);
    const tamCentral = cola.readUInt32LE(fin + 12);
    const central = Buffer.alloc(tamCentral);
    readSync(fd, central, 0, tamCentral, cola.readUInt32LE(fin + 16));
    const resultado: Entrada[] = [];
    let p = 0;
    for (let i = 0; i < total; i++) {
      const nl = central.readUInt16LE(p + 28);
      const local = central.readUInt32LE(p + 42);
      const cabecera = Buffer.alloc(30);
      readSync(fd, cabecera, 0, 30, local);
      resultado.push({
        nombre: central.toString('utf8', p + 46, p + 46 + nl),
        tamano: central.readUInt32LE(p + 20),
        datos: local + 30 + cabecera.readUInt16LE(26) + cabecera.readUInt16LE(28),
      });
      p += 46 + nl + central.readUInt16LE(p + 30) + central.readUInt16LE(p + 32);
    }
    return resultado;
  } finally {
    closeSync(fd);
  }
}

/** Texto del primer archivo del zip (para archivos pequeños). */
export function primerArchivoZip(archivo: string): string {
  const e = entradas(archivo)[0];
  if (!e) throw new Error(`${archivo} está vacío`);
  return inflateRawSync(readFileSync(archivo).subarray(e.datos, e.datos + e.tamano)).toString('utf8');
}

/** Flujo descomprimido de la entrada `nombre`, sin descomprimirla a disco ni cargarla en memoria. */
export function flujoEntradaZip(archivo: string, nombre: string): Readable {
  const e = entradas(archivo).find((x) => x.nombre === nombre);
  if (!e) throw new Error(`${archivo} no contiene ${nombre}`);
  return createReadStream(archivo, { start: e.datos, end: e.datos + e.tamano - 1 }).pipe(createInflateRaw());
}
