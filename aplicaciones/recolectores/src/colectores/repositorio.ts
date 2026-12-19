import { esquemaFuenteServicio } from '@maninhood/contratos';
import type { EstadoLectura, FuenteColector } from './tipos.js';

interface FilaFuente {
  id: string;
  servicio_id: string;
  rol: string;
  nombre: string;
  url: string;
  url_sitio: string;
  url_terminos: string | null;
  formato: string;
  licencia: string;
  atribucion: string;
  notas_terminos: string;
  estado: string;
  es_ejemplo: number;
  robots: string;
  robots_comprobado_en: string | null;
  lecturas_json: string;
  ultima_lectura_en: string | null;
  actualizado_en: string;
}

function aFuente(f: FilaFuente): FuenteColector {
  const base = esquemaFuenteServicio.parse({
    id: f.id,
    servicioId: f.servicio_id,
    rol: f.rol,
    nombre: f.nombre,
    url: f.url,
    urlSitio: f.url_sitio,
    urlTerminos: f.url_terminos,
    formato: f.formato,
    licencia: f.licencia,
    atribucion: f.atribucion,
    notasTerminos: f.notas_terminos,
    estado: f.estado,
    esEjemplo: f.es_ejemplo === 1,
    robots: f.robots,
    robotsComprobadoEn: f.robots_comprobado_en,
    ultimaLecturaEn: f.ultima_lectura_en,
    actualizadoEn: f.actualizado_en,
  });
  let lecturas: Record<string, EstadoLectura> = {};
  try {
    const bruto: unknown = JSON.parse(f.lecturas_json);
    if (bruto && typeof bruto === 'object' && !Array.isArray(bruto)) lecturas = bruto as Record<string, EstadoLectura>;
  } catch {
    // Estado condicional ilegible: se descarta y la lectura será completa.
  }
  return { ...base, lecturas };
}

export async function fuentesDeServicio(db: D1Database, servicio: string): Promise<FuenteColector[]> {
  const { results } = await db.prepare('SELECT * FROM fuentes_servicio WHERE servicio_id = ? ORDER BY rol, id').bind(servicio).all<FilaFuente>();
  return results.map(aFuente);
}

export async function obtenerFuenteServicio(db: D1Database, id: string): Promise<FuenteColector | null> {
  const fila = await db.prepare('SELECT * FROM fuentes_servicio WHERE id = ?').bind(id).first<FilaFuente>();
  return fila ? aFuente(fila) : null;
}

/** Solo las aprobadas; las de ejemplo únicamente en MODO local. */
export const fuentesUsables = (fuentes: readonly FuenteColector[], modo: string): FuenteColector[] =>
  fuentes.filter((f) => f.estado === 'aprobado' && f.formato !== 'enlace' && (!f.esEjemplo || modo === 'local'));

export function sentenciaGuardarEstadoFuente(db: D1Database, f: FuenteColector, ultimaLecturaEn: string | null): D1PreparedStatement {
  return db
    .prepare('UPDATE fuentes_servicio SET robots = ?, robots_comprobado_en = ?, lecturas_json = ?, ultima_lectura_en = COALESCE(?, ultima_lectura_en) WHERE id = ?')
    .bind(f.robots, f.robotsComprobadoEn, JSON.stringify(f.lecturas), ultimaLecturaEn, f.id);
}
