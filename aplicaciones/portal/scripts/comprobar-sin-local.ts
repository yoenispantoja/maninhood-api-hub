// Falla si un build publicable (staging) conserva rastros de una máquina de desarrollo (localhost,
// 127.0.0.1, comandos «npm run») o de datos no reales (x-estado «datos-de-prueba», «ejemplo ilustrativo»).
// Se excluye vendor/ (Scalar, de terceros).
// Uso: node scripts/comprobar-sin-local.ts <directorio-del-build>
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const RASTROS = /localhost|127\.0\.0\.1|\[::1\]|npm run|x-estado"\s*:\s*"datos-de-prueba"|ejemplo ilustrativo/i;
const TEXTO = /\.(html|js|mjs|css|json|map|txt|webmanifest|xml)$|^_(headers|redirects)$/;

function* archivos(directorio: string): Generator<string> {
  for (const nombre of readdirSync(directorio)) {
    const ruta = join(directorio, nombre);
    if (statSync(ruta).isDirectory()) {
      if (nombre !== 'vendor') yield* archivos(ruta);
    } else if (TEXTO.test(nombre)) {
      yield ruta;
    }
  }
}

/** Devuelve «archivo: coincidencia» por cada rastro hallado. */
function buscarRastrosLocales(directorio: string): string[] {
  const hallazgos: string[] = [];
  for (const ruta of archivos(directorio)) {
    const coincidencia = RASTROS.exec(readFileSync(ruta, 'utf8'));
    if (coincidencia) hallazgos.push(`${relative(directorio, ruta)}: «${coincidencia[0]}»`);
  }
  return hallazgos;
}

{
  const directorio = process.argv[2];
  if (!directorio) throw new Error('Indica el directorio del build.');
  const hallazgos = buscarRastrosLocales(directorio);
  if (hallazgos.length > 0) {
    console.error(`El build contiene rastros de desarrollo local o de datos no reales:\n  ${hallazgos.join('\n  ')}`);
    process.exit(1);
  }
  console.warn('Sin rastros de localhost, 127.0.0.1, «npm run», datos-de-prueba ni «ejemplo ilustrativo» en el build (excluido vendor/).');
}
