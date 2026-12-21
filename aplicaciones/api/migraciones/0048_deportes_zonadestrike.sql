-- /v1/deportes: encuentros, resultados y posiciones. La fuente (ZonaDeStrike) EMPUJA sus datos a la ingesta
-- autenticada de la API (POST /ingesta/deportes); no hay lectura. Aprobada por Yoenis el 19/12/2026.
-- El servicio sigue en_pruebas (404 en público) hasta que lleguen datos reales: publicarlo es un paso aparte.
-- Debe coincidir con paquetes/contratos/src/motor/fichas-iniciales.ts (lo comprueba motor.test.ts).
INSERT OR IGNORE INTO servicios (id, estado, licencia_estado) VALUES ('deportes', 'pendiente', 'pendiente');

INSERT INTO fichas_servicio (id, nombre, dominio, descripcion, contrato, filtros_json, origen, fuente_json, frescura_json,
  ciclo, visibilidad, widget, datos_prueba, unidades, actualizado_en) VALUES
  ('deportes', 'Deportes', 'Entretenimiento', 'Encuentros, resultados y posiciones de competiciones deportivas (béisbol primero, fútbol después): equipos, marcador, estado y hora UTC. Un marcador desconocido es null, nunca 0-0. Datos que ZonaDeStrike envía a la plataforma.', 'deportes',
   '["competicion","fecha","estado","equipo"]', 'externa',
   '{"nombre":"ZonaDeStrike (envío autenticado)","licencia":"Datos propios de ZonaDeStrike, de uso autorizado por su responsable","urlTerminos":null,"atribucion":"ZonaDeStrike","estado":"aprobado","notas":"Aprobada por Yoenis el 19/12/2026: ZonaDeStrike envía sus datos a la ingesta de la API. Solo hechos (equipos, marcador, estado, fecha). Ver documentacion/fuentes/deportes.md."}',
   '{"actualizacionMinutos":null,"vigenciaHoras":3,"antiguedadMaximaHoras":26}',
   'en_pruebas', 'proximamente', 0, 0, 2, '2026-12-21T00:00:00.000Z');

-- Registrar la fuente permite retirarla al instante desde /admin (rechazar o pausar borra las instantáneas de deportes)
-- y es lo que la ingesta comprueba antes de aceptar un envío. No se lee nunca (url de referencia, sin dominio real).
INSERT OR IGNORE INTO fuentes_servicio (id, servicio_id, rol, nombre, url, url_sitio, url_terminos, formato, licencia, atribucion, notas_terminos, estado, actualizado_en) VALUES
  ('zonadestrike-deportes', 'deportes', 'principal', 'ZonaDeStrike · envío a la ingesta de deportes', 'https://zonadestrike.invalid/envio', 'https://zonadestrike.invalid/', NULL, 'json', 'Datos propios de ZonaDeStrike, de uso autorizado por su responsable', 'ZonaDeStrike', 'Aprobada por Yoenis el 19/12/2026. Fuente de envío: ZonaDeStrike empuja el JSON a /ingesta/deportes con un secreto propio; la plataforma nunca la consulta. Retirable al instante.', 'aprobado', '2026-12-21T00:00:00.000Z');

INSERT OR IGNORE INTO eventos_auditoria (id, actor_id, tipo, objeto_id, fecha, detalles_sanitizados) VALUES
  ('mig0048-zonadestrike-deportes', 'migracion', 'fuente-servicio.estado', 'zonadestrike-deportes', '2026-12-21T00:00:00.000Z',
   '{"desde":"pendiente","hasta":"aprobado","motivo":"Aprobada por Yoenis el 19/12/2026: ZonaDeStrike envía sus datos a la ingesta"}');
