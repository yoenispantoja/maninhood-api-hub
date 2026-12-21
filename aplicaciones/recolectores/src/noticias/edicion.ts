import {
  MAX_NOTICIAS_SEGMENTO,
  esquemaInstantaneaNoticias,
  segmentosNoticias,
  type Fuente,
  type InstantaneaNoticias,
  type Noticia,
} from '@maninhood/contratos';
import { huella } from '../publicador.js';
import { deduplicar } from './duplicados.js';
import type { NoticiaRecopilada } from './normalizar.js';
import type { Clasificador } from './reglas.js';
import type { FuenteConEstado } from './repositorio.js';

/**
 * CONSTRUIR (2/2) y DISPONER: arma la edición (portada + una por categoría)
 * desde el conjunto de trabajo, deduplicada y clasificada con las reglas
 * vigentes, y la publica en KV como instantáneas autocontenidas.
 */

/** Ventana de la edición: titulares de las últimas 48 h. */
export const VENTANA_EDICION_HORAS = 48;
/** Tope por fuente en la portada para que ninguna acapare la edición. */
export const MAX_POR_FUENTE_PORTADA = 25;

export interface Edicion {
  segmentos: Map<string, InstantaneaNoticias>;
  totales: { recopiladas: number; duplicadas: number; excluidas: number; publicadas: number };
}

const atribucion = (f: FuenteConEstado): Fuente | null =>
  f.urlSitio.startsWith('https://') ? { nombre: f.nombre, enlace: f.urlSitio, atribucion: `Titulares y enlaces de ${f.editor}; el contenido pertenece a su medio.` } : null;

export async function construirEdicion(
  filas: readonly NoticiaRecopilada[],
  fuentes: ReadonlyMap<string, FuenteConEstado>,
  clasificador: Clasificador,
  ahora: Date,
  frescura: { vigenciaHoras: number; antiguedadMaximaHoras: number },
): Promise<Edicion> {
  // Más antiguas primero: ante un duplicado se conserva quien publicó antes.
  const ordenadas = [...filas].sort((a, b) => a.fechaPublicacion.localeCompare(b.fechaPublicacion));
  const { unicos, duplicados } = deduplicar(ordenadas);
  let excluidas = 0;
  const noticias: Noticia[] = [];
  for (const n of unicos) {
    const fuente = fuentes.get(n.fuenteId);
    if (!fuente) continue;
    if (clasificador.excluida(n.titulo)) {
      excluidas++;
      continue;
    }
    const { categorias, etiquetas } = clasificador.clasificar(n, fuente);
    noticias.push({
      id: n.id,
      titulo: n.titulo,
      // El uso permitido puede haberse restringido tras recopilar: se reaplica al publicar.
      resumen: fuente.usoPermitido === 'titular_enlace_resumen' ? n.resumen : null,
      enlace: n.enlace,
      fuente: { id: fuente.id, nombre: fuente.nombre, enlace: fuente.urlSitio },
      fechaPublicacion: n.fechaPublicacion,
      categorias,
      etiquetas: [...new Set([...etiquetas, ...n.etiquetas])].slice(0, 8),
      idioma: n.idioma,
      imagen: fuente.permiteImagen ? n.imagen : null,
    });
  }
  noticias.sort((a, b) => b.fechaPublicacion.localeCompare(a.fechaPublicacion));

  const porFuente = new Map<string, number>();
  const portada = noticias.filter((n) => {
    const total = (porFuente.get(n.fuente.id) ?? 0) + 1;
    porFuente.set(n.fuente.id, total);
    return total <= MAX_POR_FUENTE_PORTADA;
  });

  const esFixture = [...fuentes.values()].some((f) => f.esEjemplo);
  const todasLasFuentes = [...fuentes.values()].flatMap((f) => atribucion(f) ?? []);
  const segmentos = new Map<string, InstantaneaNoticias>();
  for (const segmento of segmentosNoticias) {
    const datos = (segmento === 'portada' ? portada : noticias.filter((n) => n.categorias.includes(segmento))).slice(0, MAX_NOTICIAS_SEGMENTO);
    const propias = [...new Set(datos.map((n) => n.fuente.id))].flatMap((id) => {
      const f = fuentes.get(id);
      return f ? (atribucion(f) ?? []) : [];
    });
    const fuentesSegmento = propias.length ? propias : todasLasFuentes;
    if (fuentesSegmento.length === 0) continue;
    segmentos.set(
      segmento,
      esquemaInstantaneaNoticias.parse({
        version: 1,
        servicio: 'noticias',
        segmento,
        versionDatos: `edicion-${await huella(datos)}`,
        fechaActualizacion: ahora.toISOString(),
        fechaCaducidad: new Date(ahora.getTime() + frescura.vigenciaHoras * 3_600_000).toISOString(),
        fechaLimite: new Date(ahora.getTime() + frescura.antiguedadMaximaHoras * 3_600_000).toISOString(),
        esFixture,
        fuentes: fuentesSegmento,
        datos,
      }),
    );
  }
  return { segmentos, totales: { recopiladas: filas.length, duplicadas: duplicados.length, excluidas, publicadas: portada.length } };
}

/**
 * Publica cada segmento con una escritura completa. Si los datos no cambiaron
 * solo se reescribe cuando la versión vigente ya consumió tres cuartos de su vigencia: así la
 * edición no aparece como desactualizada por falta de novedades y las escrituras de KV
 * (presupuesto: 250 al día para todo el proyecto) se gastan en lo que cambia. Con vigencia de 6 h,
 * un segmento sin novedades se reescribe cada 4,5 h como mucho (decisión documentada en
 * 05-DATOS-Y-CACHE: «necesidad de actualizar observación»; cifras en documentacion/fuentes/noticias.md).
 */
export async function publicarEdicion(kv: KVNamespace, edicion: Edicion, ahora: Date, maximoEscrituras: number): Promise<{ escrituras: number; omitidos: string[] }> {
  let escrituras = 0;
  const omitidos: string[] = [];
  for (const [segmento, instantanea] of edicion.segmentos) {
    const clave = `datos:1:noticias:${segmento}`;
    const actual = await kv.get<{ versionDatos?: string; fechaActualizacion?: string; fechaCaducidad?: string }>(clave, 'json');
    if (actual?.versionDatos === instantanea.versionDatos && actual.fechaActualizacion && actual.fechaCaducidad) {
      const desde = Date.parse(actual.fechaActualizacion);
      const limite = desde + 0.75 * (Date.parse(actual.fechaCaducidad) - desde);
      if (ahora.getTime() < limite) continue;
    }
    if (escrituras >= maximoEscrituras) {
      omitidos.push(segmento);
      continue;
    }
    await kv.put(clave, JSON.stringify(instantanea));
    escrituras++;
  }
  return { escrituras, omitidos };
}
