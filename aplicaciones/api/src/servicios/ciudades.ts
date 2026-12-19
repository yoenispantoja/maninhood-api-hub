import { POBLACION_INDICE_CIUDADES, esquemaConsultaCiudades } from '@maninhood/contratos';
import type { z } from 'zod';
import { PAISES_CON_CIUDADES, cargadores } from './datos/ciudades/cargadores.js';
import indice from './datos/ciudades/indice.json' with { type: 'json' };
import { normalizar } from './texto.js';
import type { DefinicionServicio } from './tipos.js';

type ConsultaCiudades = z.output<typeof esquemaConsultaCiudades>;

// Fila de GeoNames cities15000 compilada por scripts/geo/construir-ciudades.ts (CC BY 4.0):
// [id, nombre, nombreAscii, region, latitud, longitud, poblacion, zonaHoraria, esCapital].
type Fila = readonly [number, string, string, string, number, number, number, string, 0 | 1];
const INDICE = indice as unknown as readonly (Fila & readonly [...Fila, string])[];

const FUENTES = [
  { nombre: 'GeoNames', enlace: 'https://www.geonames.org/', atribucion: 'Ciudades: GeoNames (CC BY 4.0).' },
];

const aRespuesta = (f: Fila, pais: string) => ({
  id: f[0], nombre: f[1], nombreAscii: f[2] || f[1], pais, region: f[3], latitud: f[4], longitud: f[5], poblacion: f[6], zonaHoraria: f[7], esCapital: f[8] === 1,
});

// Un país se analiza una sola vez por aislado del Worker; las peticiones siguientes reutilizan la lista.
const cache = new Map<string, Promise<readonly Fila[]>>();
function filasDe(pais: string): Promise<readonly Fila[]> {
  const cargador = cargadores[pais];
  if (!cargador) return Promise.resolve([]);
  let filas = cache.get(pais);
  if (!filas) {
    filas = cargador().then((m) => m.default as readonly Fila[]);
    cache.set(pais, filas);
  }
  return filas;
}

export const servicioCiudades: DefinicionServicio<ConsultaCiudades> = {
  contrato: 'ciudades',
  camposMinimos: ['id'],
  esquemaConsulta: esquemaConsultaCiudades,
  async resolver({ pais, q, region, poblacionMinima, cantidad = 50, pagina = 1 }, { reloj }) {
    const advertencias: string[] = [];
    // Los índices están ordenados por población descendente: ese es el orden de las páginas.
    const origen: readonly (readonly [Fila, string])[] = pais
      ? (await filasDe(pais)).map((f) => [f, pais] as const)
      : INDICE.map((f) => [f, f[9] as string] as const);
    if (pais && !PAISES_CON_CIUDADES.has(pais)) advertencias.push(`No hay ciudades de 15 000 habitantes o más para el país ${pais}.`);
    if (!pais) advertencias.push(`Sin país, la búsqueda solo cubre ciudades de ${POBLACION_INDICE_CIUDADES.toLocaleString('es-ES')} habitantes o más.`);
    const prefijo = q ? normalizar(q) : '';
    const zona = region ? normalizar(region) : '';
    const filtradas = origen.filter(
      ([f]) =>
        (poblacionMinima === undefined || f[6] >= poblacionMinima) &&
        (!zona || normalizar(f[3]) === zona) &&
        (!prefijo || normalizar(f[1]).startsWith(prefijo) || (f[2] !== '' && normalizar(f[2]).startsWith(prefijo))),
    );
    const ahora = reloj.ahora();
    return {
      datos: filtradas.slice((pagina - 1) * cantidad, pagina * cantidad).map(([f, p]) => aRespuesta(f, p)),
      metadatos: {
        fuentes: FUENTES,
        fechaActualizacion: ahora.toISOString(),
        // Catálogo estático: cambia solo con una nueva versión de la API.
        fechaCaducidad: new Date(ahora.getTime() + 86_400_000).toISOString(),
        desactualizado: false,
        versionDatos: 'catalogo-estatico',
        paginacion: { pagina, cantidad, hayMas: pagina * cantidad < filtradas.length },
        ...(advertencias.length > 0 && { advertencias }),
      },
    };
  },
};
