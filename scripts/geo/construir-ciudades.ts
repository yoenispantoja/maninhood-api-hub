// Prepara los datos de /v1/ciudades para KV (.cache-datos/kv/ciudades.json, gitignored):
//   · ciudades de GeoNames con ≥ 15 000 habitantes (cities15000, CC BY 4.0), una clave por país
//     para que una petición solo lea y analice el JSON de su país;
//   · región = nombre de admin1 (admin1CodesASCII.txt de GeoNames; si falta, el código);
//   · nombres de ciudad y región en español cuando GeoNames los tiene (nombres-es.json); la forma anterior
//     se guarda aparte, solo si difiere, para que `q` y `region` sigan aceptándola;
//   · clave indice-100k: las ciudades de ≥ 100 000 habitantes de todos los países, para `q` sin `pais`.
// Lee solo de .cache-datos/geo (gitignored); ninguna petición pública usa estas fuentes.
// Uso: node scripts/geo/construir-ciudades.ts
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { primerArchivoZip } from './zip.ts';

const cache = (nombre: string) => new URL(`../../.cache-datos/geo/${nombre}`, import.meta.url);
const salida = new URL('../../.cache-datos/kv/', import.meta.url);
const POBLACION_INDICE = 100_000;

const regiones = new Map(
  readFileSync(cache('admin1CodesASCII.txt'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split('\t'))
    .map((c) => [c[0] ?? '', c[1] ?? ''] as const),
);

// Nombres en español de GeoNames (alternateNamesV2, idioma `es`), extraídos por extraer-nombres-es.ts.
// Si no hay nombre en español se conserva el de GeoNames: nunca se traduce ni se inventa.
if (!existsSync(cache('nombres-es.json'))) throw new Error('Falta .cache-datos/geo/nombres-es.json: ejecuta antes scripts/geo/extraer-nombres-es.ts');
const es = JSON.parse(readFileSync(cache('nombres-es.json'), 'utf8')) as { ciudades: Record<string, string>; regiones: Record<string, string> };
const normalizar = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const sinDiacriticos = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '');
/** «Provincia de La Habana» → «La Habana»: se quita el tipo administrativo de los nombres españoles de región (duplicado en el servicio, que lo aplica al filtro `region`). */
const sinTipo = (t: string) => t.replace(/^(?:[Pp]rovincia|[Cc]omunidad [Aa]utónoma|[Cc]omunidad [Ff]oral|[Dd]epartamento) (?:de|del) (?=[A-ZÁÉÍÓÚÑ])/, '');
/** Forma anterior (GeoNames por defecto) solo si, normalizada, difiere de la española: es lo único que añade coincidencias. */
const alternativa = (anterior: string, actual: string) => (normalizar(anterior) === normalizar(actual) ? '' : anterior);

// Fila (nombreAscii vacío si coincide con nombre; coordenadas a 4 decimales ≈ 11 m): [id, nombre, nombreAscii, region, latitud, longitud, poblacion, zonaHoraria, esCapital (0/1), nombre anterior, región anterior]. Los dos últimos solo si difieren del español (se omiten al final si van vacíos).
type Fila = [number, string, string, string, number, number, number, string, 0 | 1, string, string];
let nombresCambiados = 0;
const regionesCambiadas = new Set<string>();
const porPais = new Map<string, Fila[]>();
for (const linea of primerArchivoZip(cache('cities15000.zip').pathname.replace(/^\/([A-Za-z]:)/, '$1')).split('\n').filter(Boolean)) {
  const c = linea.split('\t');
  const pais = c[8] ?? '';
  const admin1 = c[10] ?? '';
  if (!pais || !c[17]) continue;
  const nombreEs = es.ciudades[c[0] ?? ''];
  const nombre = nombreEs ?? c[1] ?? '';
  const regionAnterior = regiones.get(`${pais}.${admin1}`) ?? admin1;
  const regionEs = sinTipo(es.regiones[`${pais}.${admin1}`] ?? regionAnterior);
  // Con nombre español, el ASCII se deriva de él; sin nombre español se conserva el de GeoNames.
  const ascii = nombreEs ? (sinDiacriticos(nombre) === nombre ? '' : sinDiacriticos(nombre)) : c[2] === c[1] ? '' : (c[2] ?? '');
  const altNombre = nombreEs ? alternativa(c[2] || (c[1] ?? ''), nombre) : '';
  const altRegion = alternativa(regionAnterior, regionEs);
  if (altNombre || (nombreEs && nombreEs !== c[1])) nombresCambiados++;
  if (altRegion) regionesCambiadas.add(`${pais}.${admin1}`);
  const fila: Fila = [Number(c[0]), nombre, ascii, regionEs, Number(Number(c[4]).toFixed(4)), Number(Number(c[5]).toFixed(4)), Number(c[14]), c[17], c[7] === 'PPLC' ? 1 : 0, altNombre, altRegion];
  porPais.set(pais, [...(porPais.get(pais) ?? []), fila]);
}

// Lote para KV: una clave por país y otra con el índice. Se carga con
// `npm run geo:cargar-kv` (aplicaciones/api); nada de esto entra en el bundle del Worker.
const lote: { key: string; value: string }[] = [];
const indice: [...Fila, string][] = [];
const recortar = (f: Fila) => (f[10] ? f : f[9] ? f.slice(0, 10) : f.slice(0, 9));
for (const [pais, filas] of [...porPais].sort((a, b) => a[0].localeCompare(b[0]))) {
  // Más pobladas primero: es el orden de las páginas.
  filas.sort((a, b) => b[6] - a[6] || a[0] - b[0]);
  // Por país se omiten las alternativas vacías del final; el índice las lleva siempre, con el país detrás.
  lote.push({ key: `datos:1:ciudades:${pais}`, value: JSON.stringify(filas.map(recortar)) });
  indice.push(...filas.filter((f) => f[6] >= POBLACION_INDICE).map((f): [...Fila, string] => [...f, pais]));
}
indice.sort((a, b) => b[6] - a[6] || a[0] - b[0]);
lote.push({ key: 'datos:1:ciudades:indice-100k', value: JSON.stringify(indice) });
mkdirSync(salida, { recursive: true });
writeFileSync(new URL('ciudades.json', salida), JSON.stringify(lote));
process.stdout.write(`países ${porPais.size}, ciudades ${[...porPais.values()].reduce((n, f) => n + f.length, 0)}, índice ${indice.length}, nombres cambiados ${nombresCambiados}, regiones cambiadas ${regionesCambiadas.size}\n`);
