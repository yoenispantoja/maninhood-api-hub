import { esquemaFuenteNoticias, esquemaRegla, type DatosFuenteNoticias, type DatosRegla, type FuenteNoticias, type Regla } from '@maninhood/contratos';

/** Acceso a `fuentes_noticias` y `reglas_clasificacion` desde la administración. */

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
  recomendacion: string | null;
  terminos_verificados_en: string | null;
  robots: string;
  robots_comprobado_en: string | null;
  ultima_lectura_en: string | null;
  actualizado_en: string;
}

const aFuente = (f: FilaFuente): FuenteNoticias =>
  esquemaFuenteNoticias.parse({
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
    recomendacion: f.recomendacion,
    terminosVerificadosEn: f.terminos_verificados_en,
    robots: f.robots,
    robotsComprobadoEn: f.robots_comprobado_en,
    ultimaLecturaEn: f.ultima_lectura_en,
    actualizadoEn: f.actualizado_en,
  });

export async function listarFuentes(db: D1Database): Promise<FuenteNoticias[]> {
  const { results } = await db.prepare('SELECT * FROM fuentes_noticias ORDER BY estado, nombre').all<FilaFuente>();
  return results.map(aFuente);
}

export async function obtenerFuente(db: D1Database, id: string): Promise<FuenteNoticias | null> {
  const fila = await db.prepare('SELECT * FROM fuentes_noticias WHERE id = ?').bind(id).first<FilaFuente>();
  return fila ? aFuente(fila) : null;
}

const valoresFuente = (d: DatosFuenteNoticias) => [
  d.nombre,
  d.editor,
  d.urlFeed,
  d.urlSitio,
  d.urlTerminos,
  d.formato,
  d.idioma,
  JSON.stringify(d.categorias),
  JSON.stringify(d.etiquetas),
  d.usoPermitido,
  d.permiteImagen ? 1 : 0,
  d.frecuenciaMinutos,
  d.notasTerminos,
];

/** Toda fuente nueva nace «pendiente»: aprobarla es una acción explícita y auditada. */
export function sentenciaCrearFuente(db: D1Database, id: string, d: DatosFuenteNoticias, ahora: string): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO fuentes_noticias (nombre, editor, url_feed, url_sitio, url_terminos, formato, idioma, categorias_json, etiquetas_json,
       uso_permitido, permite_imagen, frecuencia_minutos, notas_terminos, id, estado, actualizado_en)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendiente', ?)`,
    )
    .bind(...valoresFuente(d), id, ahora);
}

/**
 * Editar una fuente aprobada la devuelve a «pendiente» si cambia su URL o su uso
 * permitido: lo aprobado fue esa URL con esas condiciones. También olvida la
 * comprobación de robots y la lectura condicional de la URL anterior.
 */
export function sentenciaActualizarFuente(db: D1Database, id: string, d: DatosFuenteNoticias, ahora: string): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE fuentes_noticias SET
         estado = CASE WHEN estado = 'aprobado' AND (url_feed <> ?3 OR uso_permitido <> ?10 OR permite_imagen <> ?11) THEN 'pendiente' ELSE estado END,
         robots = CASE WHEN url_feed <> ?3 THEN 'sin_comprobar' ELSE robots END,
         robots_comprobado_en = CASE WHEN url_feed <> ?3 THEN NULL ELSE robots_comprobado_en END,
         etag = CASE WHEN url_feed <> ?3 THEN NULL ELSE etag END,
         ultima_modificacion = CASE WHEN url_feed <> ?3 THEN NULL ELSE ultima_modificacion END,
         nombre = ?1, editor = ?2, url_feed = ?3, url_sitio = ?4, url_terminos = ?5, formato = ?6, idioma = ?7, categorias_json = ?8,
         etiquetas_json = ?9, uso_permitido = ?10, permite_imagen = ?11, frecuencia_minutos = ?12, notas_terminos = ?13, actualizado_en = ?14
       WHERE id = ?15`,
    )
    .bind(...valoresFuente(d), ahora, id);
}

interface FilaRegla {
  id: string;
  tipo: string;
  valor: string;
  categoria: string | null;
  etiqueta: string | null;
  peso: number;
  activa: number;
}

export async function listarReglas(db: D1Database): Promise<Regla[]> {
  const { results } = await db.prepare('SELECT * FROM reglas_clasificacion ORDER BY tipo, categoria, id').all<FilaRegla>();
  return results.map((r) => esquemaRegla.parse({ ...r, activa: r.activa === 1 }));
}

export function sentenciaGuardarRegla(db: D1Database, id: string, r: DatosRegla): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO reglas_clasificacion (id, tipo, valor, categoria, etiqueta, peso, activa) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
       ON CONFLICT (id) DO UPDATE SET tipo = ?2, valor = ?3, categoria = ?4, etiqueta = ?5, peso = ?6, activa = ?7`,
    )
    .bind(id, r.tipo, r.valor, r.categoria, r.etiqueta, r.peso, r.activa ? 1 : 0);
}
