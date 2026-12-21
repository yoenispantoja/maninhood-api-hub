import { POBLACION_INDICE_CIUDADES, esquemaConsultaCiudades } from '@maninhood/contratos';
import type { z } from 'zod';
import { claveInstantanea } from '../almacenamiento/instantaneas-kv.js';
import { normalizar } from './texto.js';
import type { DefinicionServicio } from './tipos.js';

type ConsultaCiudades = z.output<typeof esquemaConsultaCiudades>;

// Fila de GeoNames cities15000 compilada por scripts/geo/construir-ciudades.ts (CC BY 4.0) y cargada
// en KV (`datos:1:ciudades:{PAIS}` e `indice-100k`, este con el país añadido al final):
// [id, nombre, nombreAscii, region, latitud, longitud, poblacion, zonaHoraria, esCapital, nombreAnterior?, regionAnterior?].
// Nombre y región van en español cuando GeoNames lo tiene; las formas anteriores (inglés o idioma local)
// solo se guardan si difieren, para que `q` y `region` las sigan aceptando. En el índice, el país va en la posición 11.
type Fila = readonly [number, string, string, string, number, number, number, string, 0 | 1, string?, string?];

const FUENTES = [
  { nombre: 'GeoNames', enlace: 'https://www.geonames.org/', atribucion: 'Ciudades: GeoNames (CC BY 4.0).' },
];

// «La Habana» también se busca como «habana»: se ignora el artículo inicial.
const sinArticulo = (n: string) => n.replace(/^(el|la|los|las) /, '');
const empiezaPor = (nombre: string | undefined, prefijo: string) => {
  if (!nombre) return false;
  const n = normalizar(nombre);
  return n.startsWith(prefijo) || sinArticulo(n).startsWith(prefijo);
};
const esRegion = (region: string | undefined, zona: string) => !!region && sinArticulo(normalizar(region)) === zona;

// El nombre español de la región se publica sin su tipo administrativo («La Habana», no «Provincia de La
// Habana»); el filtro `region` acepta ambas formas. Misma expresión que scripts/geo/construir-ciudades.ts.
const sinTipo = (t: string) => t.replace(/^(?:[Pp]rovincia|[Cc]omunidad [Aa]utónoma|[Cc]omunidad [Ff]oral|[Dd]epartamento) (?:de|del) (?=[A-ZÁÉÍÓÚÑ])/, '');

const aRespuesta = (f: Fila, pais: string) => ({
  id: f[0], nombre: f[1], nombreAscii: f[2] || f[1], pais, region: f[3], latitud: f[4], longitud: f[5], poblacion: f[6], zonaHoraria: f[7], esCapital: f[8] === 1,
});

export const servicioCiudades: DefinicionServicio<ConsultaCiudades> = {
  contrato: 'ciudades',
  camposMinimos: ['id'],
  esquemaConsulta: esquemaConsultaCiudades,
  async resolver({ pais, q, region, poblacionMinima, cantidad = 50, pagina = 1 }, { reloj, instantaneas }, servicio) {
    const advertencias: string[] = [];
    // Solo se lee la clave pedida: la del país o, sin país, el índice de ciudades grandes.
    const bruta = await instantaneas.leer(claveInstantanea(servicio, pais ?? 'indice-100k'));
    const filas = Array.isArray(bruta) ? (bruta as unknown[][]) : [];
    // Ordenadas por población descendente: ese es el orden de las páginas.
    const origen: readonly (readonly [Fila, string])[] = filas.map((f) => [f as unknown as Fila, pais ?? String(f[11])] as const);
    if (pais && filas.length === 0) advertencias.push(`No hay ciudades de 15 000 habitantes o más para el país ${pais}.`);
    if (!pais) advertencias.push(`Sin país, la búsqueda solo cubre ciudades de ${POBLACION_INDICE_CIUDADES.toLocaleString('es-ES')} habitantes o más.`);
    const prefijo = q ? normalizar(q) : '';
    const zona = region ? sinArticulo(normalizar(sinTipo(region))) : '';
    const filtradas = origen.filter(
      ([f]) =>
        (poblacionMinima === undefined || f[6] >= poblacionMinima) &&
        (!zona || esRegion(f[3], zona) || esRegion(f[10], zona)) &&
        (!prefijo || empiezaPor(f[1], prefijo) || empiezaPor(f[2], prefijo) || empiezaPor(f[9], prefijo)),
    );
    const ahora = reloj.ahora();
    return {
      datos: filtradas.slice((pagina - 1) * cantidad, pagina * cantidad).map(([f, p]) => aRespuesta(f, p)),
      metadatos: {
        fuentes: FUENTES,
        fechaActualizacion: ahora.toISOString(),
        // Catálogo cargado en KV por lote: cambia solo al volver a cargarlo.
        fechaCaducidad: new Date(ahora.getTime() + 86_400_000).toISOString(),
        desactualizado: false,
        versionDatos: 'catalogo-estatico',
        paginacion: { pagina, cantidad, hayMas: pagina * cantidad < filtradas.length },
        ...(advertencias.length > 0 && { advertencias }),
      },
    };
  },
};
