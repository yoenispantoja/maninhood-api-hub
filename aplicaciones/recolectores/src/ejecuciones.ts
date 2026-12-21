/**
 * Registro de ejecuciones en D1: sirve de bloqueo contra solapes (índice único
 * parcial sobre ejecuciones abiertas), de presupuesto diario y de auditoría.
 */

export async function presupuestoUsado(db: D1Database, dia: string): Promise<{ llamadas: number; escrituras: number }> {
  const fila = await db
    .prepare('SELECT COALESCE(SUM(llamadas), 0) AS llamadas, COALESCE(SUM(escritura), 0) AS escrituras FROM ejecuciones WHERE inicio >= ?')
    .bind(`${dia}T00:00:00.000Z`)
    .first<{ llamadas: number; escrituras: number }>();
  return fila ?? { llamadas: 0, escrituras: 0 };
}

/** Uso del día de UN servicio (presupuestos propios, p. ej. marcadores). */
export async function presupuestoServicioUsado(db: D1Database, servicio: string, dia: string): Promise<{ llamadas: number; escrituras: number }> {
  const fila = await db
    .prepare('SELECT COALESCE(SUM(llamadas), 0) AS llamadas, COALESCE(SUM(escritura), 0) AS escrituras FROM ejecuciones WHERE servicio_id = ? AND inicio >= ?')
    .bind(servicio, `${dia}T00:00:00.000Z`)
    .first<{ llamadas: number; escrituras: number }>();
  return fila ?? { llamadas: 0, escrituras: 0 };
}

/** Abre una ejecución; null si ya hay otra abierta y no ha caducado. */
export async function abrirEjecucion(db: D1Database, servicio: string, ahora: Date, caducidadMs: number): Promise<string | null> {
  // Una ejecución que lleva abierta más de lo posible (p. ej. el Worker murió) se cierra.
  await db
    .prepare("UPDATE ejecuciones SET fin = ?1, resultado = 'abandonada' WHERE servicio_id = ?2 AND fin IS NULL AND inicio < ?3")
    .bind(ahora.toISOString(), servicio, new Date(ahora.getTime() - caducidadMs).toISOString())
    .run();
  const id = crypto.randomUUID();
  const insertada = await db
    .prepare('INSERT INTO ejecuciones (id, servicio_id, inicio) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
    .bind(id, servicio, ahora.toISOString())
    .run();
  return insertada.meta.changes === 1 ? id : null;
}

export async function cerrarEjecucion(
  db: D1Database,
  id: string,
  datos: { fin: Date; resultado: string; llamadas: number; escrituras: number; error?: string },
): Promise<void> {
  await db
    .prepare('UPDATE ejecuciones SET fin = ?, resultado = ?, llamadas = ?, escritura = ?, error_sanitizado = ? WHERE id = ?')
    .bind(datos.fin.toISOString(), datos.resultado, datos.llamadas, datos.escrituras, datos.error ?? null, id)
    .run();
}

export async function ultimaCorrecta(db: D1Database, servicio: string): Promise<Date | null> {
  const fila = await db
    .prepare("SELECT MAX(inicio) AS inicio FROM ejecuciones WHERE servicio_id = ? AND resultado IN ('publicada', 'sin_cambios')")
    .bind(servicio)
    .first<{ inicio: string | null }>();
  return fila?.inicio ? new Date(fila.inicio) : null;
}

export async function registrarIncidencia(db: D1Database, servicio: string | null, descripcion: string, ahora: Date): Promise<void> {
  await db
    .prepare("INSERT INTO incidencias (id, servicio_id, severidad, estado, descripcion, fecha) VALUES (?, ?, 'aviso', 'abierta', ?, ?)")
    .bind(crypto.randomUUID(), servicio, descripcion.slice(0, 300), ahora.toISOString())
    .run();
}
