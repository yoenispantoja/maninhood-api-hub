-- Decisiones de Yoenis del 19/12/2026 (ver ESTADO.md). Cada cambio de estado deja su
-- evento de auditoría con actor «migracion». Los servicios siguen en_pruebas: publicarlos
-- es un paso aparte del ciclo de vida, desde /admin.
-- Debe coincidir con paquetes/contratos/src/motor/fichas-iniciales.ts (lo comprueba motor.test.ts).

-- 1) Tasas oficiales del Banco Central de Cuba para /v1/divisas (mercado oficial-cuba).
--    Riesgo de términos asumido por el propietario: ver documentacion/fuentes/divisas.md.
INSERT INTO fuentes_servicio (id, servicio_id, rol, nombre, url, url_sitio, url_terminos, formato, licencia, atribucion, notas_terminos, estado, actualizado_en) VALUES
  ('bcc-api-tasas', 'divisas', 'principal', 'Banco Central de Cuba · API de tasas de cambio (histórico de un día)', 'https://api.bc.gob.cu/v1/tasas-de-cambio/historico', 'https://www.bc.gob.cu/tasas-de-cambio', 'https://www.bc.gob.cu/terminos', 'json', 'Sin licencia de reutilización declarada', 'Banco Central de Cuba', 'Aprobada por Yoenis el 19/12/2026 sobre la API pública del BCC; sus términos piden autorización para reproducir: riesgo asumido por el propietario, solicitar permiso formal (legal@bc.gob.cu). Una petición por moneda y día (13). Las tres tasas se publican como oficial, publica y especial.', 'aprobado', '2026-12-19T00:00:00.000Z');
INSERT INTO eventos_auditoria (id, actor_id, tipo, objeto_id, fecha, detalles_sanitizados) VALUES
  ('mig0023-bcc', 'migracion', 'fuente-servicio.estado', 'bcc-api-tasas', '2026-12-19T00:00:00.000Z',
   '{"desde":"pendiente","hasta":"aprobado","motivo":"Aprobada por Yoenis el 19/12/2026; riesgo de términos asumido, solicitar permiso formal"}');

UPDATE fichas_servicio
SET descripcion = 'Tipos de cambio informativos: mercado internacional (referencia EUR, aún solo datos de prueba) y oficial-cuba (tasas oficiales del Banco Central de Cuba en CUP por unidad: oficial, publica y especial). No es una cotización operativa.',
    filtros_json = '["base","monedas","mercado","tipo"]',
    fuente_json = '{"nombre":"Banco Central de Cuba (oficial-cuba); internacional sin fuente aprobada","licencia":"Por verificar","urlTerminos":"https://www.bc.gob.cu/terminos","atribucion":"Banco Central de Cuba","estado":"pendiente","notas":"oficial-cuba: fuente del BCC aprobada por Yoenis el 19/12/2026 asumiendo el riesgo de sus términos (ver documentacion/fuentes/divisas.md). El mercado internacional sigue con tasas sintéticas (fixture)."}'
WHERE id = 'divisas';

-- 2) Wikipedia (efemérides) aprobada tal cual, con atribución y enlace a la licencia CC BY-SA 4.0,
--    a revisar cuando se decidan los planes de pago (compartir igual).
UPDATE fuentes_servicio
SET estado = 'aprobado',
    atribucion = 'Texto de Wikipedia, disponible bajo CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/)',
    actualizado_en = '2026-12-19T00:00:00.000Z'
WHERE id = 'wikipedia-onthisday-es' AND estado = 'pendiente';
UPDATE fuentes_servicio
SET estado = 'aprobado',
    atribucion = 'Contraste con Wikipedia en inglés, CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/); su texto no se publica',
    actualizado_en = '2026-12-19T00:00:00.000Z'
WHERE id = 'wikipedia-onthisday-en' AND estado = 'pendiente';
UPDATE fichas_servicio
SET fuente_json = '{"nombre":"Wikipedia · Un día como hoy (Wikimedia)","licencia":"CC BY-SA 4.0","urlTerminos":"https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use","atribucion":"Texto de Wikipedia, disponible bajo CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/)","estado":"aprobado","notas":"Aprobada por Yoenis el 19/12/2026 tal cual (atribución, enlace a la licencia y a cada artículo); revisar el compartir igual al decidir los planes de pago. Ver documentacion/fuentes/efemerides.md."}'
WHERE id = 'efemerides';
INSERT INTO eventos_auditoria (id, actor_id, tipo, objeto_id, fecha, detalles_sanitizados) VALUES
  ('mig0023-wikipedia-es', 'migracion', 'fuente-servicio.estado', 'wikipedia-onthisday-es', '2026-12-19T00:00:00.000Z',
   '{"desde":"pendiente","hasta":"aprobado","motivo":"Aprobada por Yoenis el 19/12/2026 tal cual; revisar al decidir los planes de pago"}'),
  ('mig0023-wikipedia-en', 'migracion', 'fuente-servicio.estado', 'wikipedia-onthisday-en', '2026-12-19T00:00:00.000Z',
   '{"desde":"pendiente","hasta":"aprobado","motivo":"Aprobada por Yoenis el 19/12/2026 tal cual; revisar al decidir los planes de pago"}');
