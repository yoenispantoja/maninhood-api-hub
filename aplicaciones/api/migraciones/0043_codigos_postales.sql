-- /v1/codigos-postales: nuevo servicio de catálogo estático (GeoNames CC BY 4.0), publicado.
-- Debe coincidir con paquetes/contratos/src/motor/fichas-iniciales.ts (lo comprueba motor.test.ts).
INSERT OR IGNORE INTO servicios (id, estado, licencia_estado) VALUES ('codigos-postales', 'pendiente', 'pendiente');

INSERT INTO fichas_servicio (id, nombre, dominio, descripcion, contrato, filtros_json, origen, fuente_json, frescura_json,
  ciclo, visibilidad, widget, datos_prueba, unidades, actualizado_en) VALUES
  ('codigos-postales', 'Códigos postales', 'Utilidades', 'Códigos postales de España, Estados Unidos, México, Uruguay, Argentina y Colombia: lugar, región, coordenadas y búsqueda por comienzo del código. Catálogo en KV, sin consultas externas.', 'codigos-postales', '["pais","codigo","q"]', 'catalogo', '{"nombre":"GeoNames (códigos postales)","licencia":"CC BY 4.0","urlTerminos":"https://download.geonames.org/export/zip/readme.txt","atribucion":"Códigos postales: GeoNames (CC BY 4.0).","estado":"aprobado","notas":"Ver documentacion/fuentes/codigos-postales.md. Solo países sin restricciones propias en el readme de GeoNames; Argentina llega con las 5 primeras posiciones."}', '{"actualizacionMinutos":null,"vigenciaHoras":24,"antiguedadMaximaHoras":8760}', 'publicado', 'visible', 0, 0, 1, '2026-12-19T00:00:00.000Z');
