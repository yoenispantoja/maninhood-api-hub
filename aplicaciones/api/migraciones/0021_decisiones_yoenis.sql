-- Decisiones de Yoenis del 19/12/2026 (ver ESTADO.md, «Candidatos §2»).
-- Cada cambio de estado deja su evento de auditoría con actor «migracion».

-- 1) Asere aprobada para noticias. Sus términos permiten reproducir citando la
--    fuente; cada noticia ya sale con el objeto «fuente» (id, nombre, enlace).
UPDATE fuentes_noticias SET estado = 'aprobado', actualizado_en = '2026-12-19T00:00:00.000Z'
  WHERE id = 'asere' AND estado = 'pendiente';
INSERT INTO eventos_auditoria (id, actor_id, tipo, objeto_id, fecha, detalles_sanitizados) VALUES
  ('mig0021-asere', 'migracion', 'fuente.estado', 'asere', '2026-12-19T00:00:00.000Z',
   '{"desde":"pendiente","hasta":"aprobado","motivo":"Aprobada por Yoenis el 19/12/2026"}');

-- 2) MET Norway aprobada como fuente de /v1/tiempo. El servicio sigue en_pruebas:
--    publicarlo es un paso aparte del ciclo de vida, desde /admin.
UPDATE fuentes_servicio SET estado = 'aprobado', actualizado_en = '2026-12-19T00:00:00.000Z'
  WHERE id = 'met-no-locationforecast' AND estado = 'pendiente';
UPDATE fichas_servicio SET fuente_json = json_set(fuente_json, '$.estado', 'aprobado',
  '$.notas', 'Aprobada por Yoenis el 19/12/2026. Ver documentacion/fuentes/tiempo.md.')
  WHERE id = 'tiempo';
INSERT INTO eventos_auditoria (id, actor_id, tipo, objeto_id, fecha, detalles_sanitizados) VALUES
  ('mig0021-met-no', 'migracion', 'fuente-servicio.estado', 'met-no-locationforecast', '2026-12-19T00:00:00.000Z',
   '{"desde":"pendiente","hasta":"aprobado","motivo":"Aprobada por Yoenis el 19/12/2026"}');

-- 3) Plan para las apps propias de ManinHood (Chismecitos, ZonaDeStrike…), donde
--    un widget lo piden muchos navegadores. Sube la subcuota pública sin tocar la
--    regla de contar antes de leer la caché. Solo se asigna a mano, nunca al registrarse.
--    Cabe en el tope global de 5.000 peticiones/día de 09-COSTES.
INSERT OR IGNORE INTO planes (id, nombre, limite_diario, limite_minuto, limite_publico_diario, max_aplicaciones) VALUES
  ('propio', 'Apps propias de ManinHood', 2000, 60, 2000, 5);
