/**
 * Auditoría de acciones administrativas en `eventos_auditoria`: quién, cuándo,
 * qué y sobre qué objeto. Los detalles nunca incluyen secretos ni tokens.
 */
export function sentenciaAuditoria(
  db: D1Database,
  evento: { actor: string; tipo: string; objeto: string | null; detalles?: Record<string, unknown>; fecha: Date },
): D1PreparedStatement {
  return db
    .prepare('INSERT INTO eventos_auditoria (id, actor_id, tipo, objeto_id, fecha, detalles_sanitizados) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(
      crypto.randomUUID(),
      evento.actor,
      evento.tipo,
      evento.objeto,
      evento.fecha.toISOString(),
      evento.detalles ? JSON.stringify(evento.detalles).slice(0, 2000) : null,
    );
}
