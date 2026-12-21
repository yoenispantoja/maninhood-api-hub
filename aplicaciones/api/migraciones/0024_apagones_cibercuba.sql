-- /v1/apagones: situación eléctrica de Cuba desde la portada del Observatorio de Apagones de CiberCuba.
-- Decisión de Yoenis del 19/12/2026: publicar mientras CiberCuba responde la solicitud de permiso
-- (su aviso legal prohíbe reutilizar sin autorización). Condiciones: solo gratuito, crédito y enlace
-- en cada respuesta y retirable al instante (pausar el servicio o la fuente desde /admin).
-- El servicio sigue en_pruebas: publicarlo es un paso aparte del ciclo de vida.
-- Debe coincidir con paquetes/contratos/src/motor/fichas-iniciales.ts (lo comprueba motor.test.ts).
INSERT OR IGNORE INTO servicios (id, estado, licencia_estado) VALUES ('apagones', 'pendiente', 'pendiente');

INSERT INTO fichas_servicio (id, nombre, dominio, descripcion, contrato, filtros_json, origen, fuente_json, frescura_json,
  ciclo, visibilidad, widget, datos_prueba, unidades, actualizado_en) VALUES
  ('apagones', 'Apagones', 'Actualidad', 'Situación eléctrica de Cuba: parte nacional del SEN (disponibilidad, demanda y afectación en MW), estado de la red, unidades de las termoeléctricas fuera de servicio e incidencias recientes. Solo hechos, con crédito y enlace a CiberCuba.', 'apagones', '["fecha"]', 'externa', '{"nombre":"CiberCuba · Observatorio de Apagones","licencia":"Sin licencia de reutilización (aviso legal de CiberCuba)","urlTerminos":"https://www.cibercuba.com/politica-de-privacidad","atribucion":"CiberCuba (https://www.cibercuba.com/apagones/)","estado":"aprobado","notas":"Aprobada por Yoenis el 19/12/2026 mientras CiberCuba responde la solicitud de permiso; retirar al momento si lo piden. Solo gratuito: nunca en planes de pago. Ver documentacion/fuentes/apagones.md."}', '{"actualizacionMinutos":480,"vigenciaHoras":12,"antiguedadMaximaHoras":36}', 'en_pruebas', 'proximamente', 0, 0, 1, '2026-12-21T00:00:00.000Z');

INSERT INTO fuentes_servicio (id, servicio_id, rol, nombre, url, url_sitio, url_terminos, formato, licencia, atribucion, notas_terminos, estado, actualizado_en) VALUES
  ('cibercuba-apagones', 'apagones', 'principal', 'CiberCuba · Observatorio de Apagones (portada)', 'https://www.cibercuba.com/apagones/', 'https://www.cibercuba.com/apagones/', 'https://www.cibercuba.com/politica-de-privacidad', 'html', 'Sin licencia de reutilización (aviso legal de CiberCuba)', 'CiberCuba', 'Aprobada por Yoenis el 19/12/2026 mientras CiberCuba responde la solicitud de permiso; retirar al momento si lo piden. Su aviso legal prohíbe reproducir, extraer o reutilizar contenidos sin autorización: solo se extraen hechos (cifras, fechas, estados y lugares), nunca texto editorial. Solo gratuito, con crédito y enlace en cada respuesta. robots.txt no bloquea /apagones; una lectura cada 8 h como máximo. Ver documentacion/fuentes/apagones.md.', 'aprobado', '2026-12-21T00:00:00.000Z');
INSERT INTO eventos_auditoria (id, actor_id, tipo, objeto_id, fecha, detalles_sanitizados) VALUES
  ('mig0024-cibercuba-apagones', 'migracion', 'fuente-servicio.estado', 'cibercuba-apagones', '2026-12-21T00:00:00.000Z',
   '{"desde":"pendiente","hasta":"aprobado","motivo":"Aprobada por Yoenis el 19/12/2026 mientras CiberCuba responde la solicitud de permiso; retirar al momento si lo piden"}');
