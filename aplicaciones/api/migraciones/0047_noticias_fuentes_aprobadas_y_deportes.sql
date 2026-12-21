-- 21/12/2026. Tres cambios de noticias, idempotentes (staging ya tiene las fuentes aprobadas).
--
-- 1. Registro de la aprobación de CiberCuba, 14ymedio y Periódico Cubano: decisión de Yoenis del 21/12/2026,
--    solo titular, crédito y enlace; retirar al momento si lo piden. Solo cambia las que aún están pendientes.
UPDATE fuentes_noticias
SET estado = 'aprobado',
    notas_terminos = 'Aprobada por Yoenis el 21/12/2026: solo titular, crédito y enlace al medio; retirar al momento si lo piden. Sus términos no están verificados como licencia de reutilización: riesgo asumido por el propietario.',
    actualizado_en = '2026-12-21T00:00:00.000Z'
WHERE id IN ('cibercuba', '14ymedio', 'periodico-cubano') AND estado = 'pendiente';

INSERT OR IGNORE INTO eventos_auditoria (id, actor_id, tipo, objeto_id, fecha, detalles_sanitizados) VALUES
  ('mig0047-cibercuba', 'migracion', 'fuente.estado', 'cibercuba', '2026-12-21T00:00:00.000Z', '{"hasta":"aprobado","motivo":"Aprobada por Yoenis el 21/12/2026: titular, crédito y enlace"}'),
  ('mig0047-14ymedio', 'migracion', 'fuente.estado', '14ymedio', '2026-12-21T00:00:00.000Z', '{"hasta":"aprobado","motivo":"Aprobada por Yoenis el 21/12/2026: titular, crédito y enlace"}'),
  ('mig0047-periodico-cubano', 'migracion', 'fuente.estado', 'periodico-cubano', '2026-12-21T00:00:00.000Z', '{"hasta":"aprobado","motivo":"Aprobada por Yoenis el 21/12/2026: titular, crédito y enlace"}');

-- 2. Deportes vacío: las reglas solo conocían «béisbol», fútbol y pocos deportes más, y titulares reales como
--    «Subcampeona mundial cubana de Baseball5…» no sumaban. Se añaden términos inequívocos (peso 3 = basta una).
INSERT OR IGNORE INTO reglas_clasificacion (id, tipo, valor, categoria, etiqueta, peso) VALUES
  ('r-deporte-terminos', 'palabra', 'baseball*|softbol|atleta*|deportista*|campeon*|subcampeon*|torneo*|pelota', 'deportes', NULL, 3);

-- 3. Frescura de noticias: vigencia 6 h en lugar de 3 (ver documentacion/fuentes/noticias.md, «Presupuesto»).
UPDATE fichas_servicio
SET frescura_json = '{"actualizacionMinutos":60,"vigenciaHoras":6,"antiguedadMaximaHoras":24}'
WHERE id = 'noticias';

-- 4. Noticias cada 2 h y no cada hora: el reparto de las 150 llamadas diarias del proyecto (ver
--    documentacion/fuentes/tiempo.md, «Presupuesto de llamadas»). Solo las cuatro fuentes aprobadas.
UPDATE fuentes_noticias SET frecuencia_minutos = 120 WHERE id IN ('asere', 'cibercuba', '14ymedio', 'periodico-cubano') AND frecuencia_minutos < 120;

-- 5. Tiempo: 22 ciudades, cada una se vuelve a leer como mucho cada 12 h; vigencia 12 h y límite 36 h.
UPDATE fichas_servicio
SET frescura_json = '{"actualizacionMinutos":60,"vigenciaHoras":12,"antiguedadMaximaHoras":36}'
WHERE id = 'tiempo';
