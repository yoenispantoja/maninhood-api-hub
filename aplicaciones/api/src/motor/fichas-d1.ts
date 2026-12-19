import { esquemaFichaServicio, type CicloServicio, type DatosFicha, type FichaServicio } from '@maninhood/contratos';

/** Acceso a `fichas_servicio` (D1). Las filas se validan con Zod al leerlas. */

interface FilaFicha {
  id: string;
  nombre: string;
  dominio: string;
  descripcion: string;
  contrato: string;
  filtros_json: string;
  origen: string;
  fuente_json: string;
  frescura_json: string;
  ciclo: string;
  visibilidad: string;
  widget: number;
  datos_prueba: number;
  unidades: number;
  actualizado_en: string;
}

function aFicha(f: FilaFicha): FichaServicio {
  return esquemaFichaServicio.parse({
    id: f.id,
    nombre: f.nombre,
    dominio: f.dominio,
    descripcion: f.descripcion,
    contrato: f.contrato,
    filtros: JSON.parse(f.filtros_json),
    origen: f.origen,
    fuente: JSON.parse(f.fuente_json),
    frescura: JSON.parse(f.frescura_json),
    ciclo: f.ciclo,
    visibilidad: f.visibilidad,
    widget: f.widget === 1,
    datosDePrueba: f.datos_prueba === 1,
    unidades: f.unidades,
    actualizadoEn: f.actualizado_en,
  });
}

export async function listarFichas(db: D1Database): Promise<FichaServicio[]> {
  const { results } = await db.prepare('SELECT * FROM fichas_servicio ORDER BY id').all<FilaFicha>();
  return results.map(aFicha);
}

export async function obtenerFicha(db: D1Database, id: string): Promise<FichaServicio | null> {
  const fila = await db.prepare('SELECT * FROM fichas_servicio WHERE id = ?').bind(id).first<FilaFicha>();
  return fila ? aFicha(fila) : null;
}

const valores = (d: DatosFicha) => [
  d.nombre,
  d.dominio,
  d.descripcion,
  d.contrato,
  JSON.stringify(d.filtros),
  d.origen,
  JSON.stringify(d.fuente),
  JSON.stringify(d.frescura),
  d.visibilidad,
  d.widget ? 1 : 0,
  d.datosDePrueba ? 1 : 0,
  d.unidades,
];

/** Sentencias para crear una ficha (en borrador) y su fila en `servicios` (claves foráneas). */
export function sentenciasCrearFicha(db: D1Database, id: string, d: DatosFicha, ahora: string): D1PreparedStatement[] {
  return [
    db.prepare("INSERT INTO servicios (id, estado, licencia_estado) VALUES (?, 'pendiente', 'pendiente')").bind(id),
    db
      .prepare(
        `INSERT INTO fichas_servicio (nombre, dominio, descripcion, contrato, filtros_json, origen, fuente_json, frescura_json,
         visibilidad, widget, datos_prueba, unidades, id, ciclo, actualizado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'borrador', ?)`,
      )
      .bind(...valores(d), id, ahora),
  ];
}

export function sentenciaActualizarFicha(db: D1Database, id: string, d: DatosFicha, ahora: string): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE fichas_servicio SET nombre = ?, dominio = ?, descripcion = ?, contrato = ?, filtros_json = ?, origen = ?, fuente_json = ?,
       frescura_json = ?, visibilidad = ?, widget = ?, datos_prueba = ?, unidades = ?, actualizado_en = ? WHERE id = ?`,
    )
    .bind(...valores(d), ahora, id);
}

/** Cambio de ciclo condicionado al ciclo leído: evita carreras entre dos operadores. */
export function sentenciaCambiarCiclo(db: D1Database, id: string, desde: CicloServicio, hasta: CicloServicio, ahora: string): D1PreparedStatement {
  return db.prepare('UPDATE fichas_servicio SET ciclo = ?, actualizado_en = ? WHERE id = ? AND ciclo = ?').bind(hasta, ahora, id, desde);
}
