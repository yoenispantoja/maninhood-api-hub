-- Servicio de divisas (mercado internacional). Pendiente hasta aprobar la fuente
-- (candidata: tipos de referencia del BCE). En local la semilla lo activa con fixtures.
INSERT INTO servicios (id, estado, licencia_estado) VALUES ('divisas', 'pendiente', 'pendiente');

-- Bloqueo de ejecuciones solapadas del recolector: como mucho una abierta por servicio.
CREATE UNIQUE INDEX idx_ejecuciones_abiertas ON ejecuciones(servicio_id) WHERE fin IS NULL;
