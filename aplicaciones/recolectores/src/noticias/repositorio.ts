import { esquemaFrescura, esquemaFuenteNoticias, esquemaRegla, type FuenteNoticias, type Regla } from '@maninhood/contratos';
import type { z } from 'zod';
import type { NoticiaRecopilada } from './normalizar.js';

/**
 * Consultas D1 del pipeline de noticias. Pensadas para el límite del plan
 * gratuito (50 consultas por invocación): inserciones en bloque con json_each
 * (un solo parámetro) y escrituras por fuente agrupadas en un batch.
 */

export const RETENCION_DIAS = 7;

interface FilaFuente {
  id: string;
  nombre: string;
  editor: string;
  url_feed: string;
  url_sitio: string;
  url_terminos: string | null;
  formato: string;
  idioma: string;
  categorias_json: string;
  etiquetas_json: string;
  uso_permitido: string;
  permite_imagen: number;
  frecuencia_minutos: number;
  notas_terminos: string;
  estado: string;
  es_ejemplo: number;
  robots: string;
  robots_comprobado_en: string | null;
  ultima_lectura_en: string | null;
  actualizado_en: string;
  etag: string | null;
  ultima_modificacion: string | null;
}

export type FuenteConEstado = FuenteNoticias & { etag: string | null; ultimaModificacion: string | null };

const aFuente = (f: FilaFuente): FuenteConEstado => ({
  ...esquemaFuenteNoticias.parse({
    id: f.id,
    nombre: f.nombre,
    editor: f.editor,
    urlFeed: f.url_feed,
    urlSitio: f.url_sitio,
    urlTerminos: f.url_terminos,
    formato: f.formato,
    idioma: f.idioma,
    categorias: JSON.parse(f.categorias_json),
    etiquetas: JSON.parse(f.etiquetas_json),
    usoPermitido: f.uso_permitido,
    permiteImagen: f.permite_imagen === 1,
    frecuenciaMinutos: f.frecuencia_minutos,
    notasTerminos: f.notas_terminos,
    estado: f.estado,
    esEjemplo: f.es_ejemplo === 1,
    robots: f.robots,
    robotsComprobadoEn: f.robots_comprobado_en,
    ultimaLecturaEn: f.ultima_lectura_en,
    actualizadoEn: f.actualizado_en,
  }),
  etag: f.etag,
  ultimaModificacion: f.ultima_modificacion,
});

export async function obtenerFuente(db: D1Database, id: string): Promise<FuenteConEstado | null> {
  const fila = await db.prepare('SELECT * FROM fuentes_noticias WHERE id = ?').bind(id).first<FilaFuente>();
  return fila ? aFuente(fila) : null;
}

/**
 * Fuentes que pueden alimentar ediciones: solo «aprobado». Las de ejemplo
 * (fixtures) únicamente en MODO local, como las tareas con licencia «fixture».
 */
export async function fuentesAprobadas(db: D1Database, modo: string): Promise<FuenteConEstado[]> {
  const { results } = await db
    .prepare("SELECT * FROM fuentes_noticias WHERE estado = 'aprobado' AND (es_ejemplo = 0 OR ?1 = 'local') ORDER BY COALESCE(ultima_lectura_en, '') ASC")
    .bind(modo)
    .all<FilaFuente>();
  return results.map(aFuente);
}

export async function listarReglas(db: D1Database): Promise<Regla[]> {
  const { results } = await db.prepare('SELECT * FROM reglas_clasificacion').all<Record<string, unknown>>();
  return results.map((r) => esquemaRegla.parse({ ...r, activa: r['activa'] === 1 }));
}

export async function frescuraNoticias(db: D1Database): Promise<z.infer<typeof esquemaFrescura>> {
  const fila = await db.prepare("SELECT frescura_json FROM fichas_servicio WHERE id = 'noticias'").first<{ frescura_json: string }>();
  return esquemaFrescura.parse(fila ? JSON.parse(fila.frescura_json) : { actualizacionMinutos: 60, vigenciaHoras: 3, antiguedadMaximaHoras: 24 });
}

/** Inserta las noticias nuevas en una sola consulta; las ya conocidas (mismo id) se ignoran. */
export function sentenciaGuardarNoticias(db: D1Database, noticias: readonly NoticiaRecopilada[], ahora: Date): D1PreparedStatement {
  return db
    .prepare(
      `INSERT OR IGNORE INTO noticias_recopiladas (id, fuente_id, titulo, resumen, enlace, fecha_publicacion, idioma, etiquetas_json, imagen, recopilada_en)
       SELECT json_extract(value, '$.id'), json_extract(value, '$.fuenteId'), json_extract(value, '$.titulo'), json_extract(value, '$.resumen'),
              json_extract(value, '$.enlace'), json_extract(value, '$.fechaPublicacion'), json_extract(value, '$.idioma'),
              json(json_extract(value, '$.etiquetas')), json_extract(value, '$.imagen'), ?2
       FROM json_each(?1)`,
    )
    .bind(JSON.stringify(noticias), ahora.toISOString());
}

export async function noticiasRecientes(db: D1Database, desde: Date, fuentes: readonly string[]): Promise<NoticiaRecopilada[]> {
  const { results } = await db
    .prepare(
      `SELECT id, fuente_id, titulo, resumen, enlace, fecha_publicacion, idioma, etiquetas_json, imagen FROM noticias_recopiladas
       WHERE fecha_publicacion >= ?1 AND fuente_id IN (SELECT value FROM json_each(?2)) ORDER BY fecha_publicacion ASC LIMIT 2000`,
    )
    .bind(desde.toISOString(), JSON.stringify(fuentes))
    .all<{ id: string; fuente_id: string; titulo: string; resumen: string | null; enlace: string; fecha_publicacion: string; idioma: string; etiquetas_json: string; imagen: string | null }>();
  return results.map((r) => ({
    id: r.id,
    fuenteId: r.fuente_id,
    titulo: r.titulo,
    resumen: r.resumen,
    enlace: r.enlace,
    fechaPublicacion: r.fecha_publicacion,
    idioma: r.idioma,
    etiquetas: JSON.parse(r.etiquetas_json) as string[],
    imagen: r.imagen,
  }));
}

export function sentenciaPurgar(db: D1Database, ahora: Date): D1PreparedStatement {
  return db.prepare('DELETE FROM noticias_recopiladas WHERE fecha_publicacion < ?').bind(new Date(ahora.getTime() - RETENCION_DIAS * 86_400_000).toISOString());
}

export interface Lectura {
  fuenteId: string;
  modo: 'ciclo' | 'manual' | 'prueba';
  inicio: Date;
  fin: Date;
  resultado: 'correcta' | 'sin_cambios' | 'error' | 'bloqueada_robots';
  leidos: number;
  aceptados: number;
  rechazados: number;
  llamadas: number;
  error?: string;
}

export function sentenciaRegistrarLectura(db: D1Database, l: Lectura): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO ejecuciones_fuente (id, fuente_id, modo, inicio, fin, resultado, leidos, aceptados, rechazados, llamadas, error_sanitizado)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(crypto.randomUUID(), l.fuenteId, l.modo, l.inicio.toISOString(), l.fin.toISOString(), l.resultado, l.leidos, l.aceptados, l.rechazados, l.llamadas, l.error ?? null);
}

export function sentenciaActualizarFuente(
  db: D1Database,
  id: string,
  cambios: { robots: string; robotsComprobadoEn: string | null; etag: string | null; ultimaModificacion: string | null; ultimaLecturaEn: string },
): D1PreparedStatement {
  return db
    .prepare('UPDATE fuentes_noticias SET robots = ?, robots_comprobado_en = ?, etag = ?, ultima_modificacion = ?, ultima_lectura_en = ? WHERE id = ?')
    .bind(cambios.robots, cambios.robotsComprobadoEn, cambios.etag, cambios.ultimaModificacion, cambios.ultimaLecturaEn, id);
}
