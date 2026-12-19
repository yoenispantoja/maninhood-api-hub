-- /v1/ciudades: nuevo servicio de catálogo estático (GeoNames CC BY 4.0), publicado.
-- Debe coincidir con paquetes/contratos/src/motor/fichas-iniciales.ts (lo comprueba motor.test.ts).
INSERT OR IGNORE INTO servicios (id, estado, licencia_estado) VALUES ('ciudades', 'pendiente', 'pendiente');

INSERT INTO fichas_servicio (id, nombre, dominio, descripcion, contrato, filtros_json, origen, fuente_json, frescura_json,
  ciclo, visibilidad, widget, datos_prueba, unidades, actualizado_en) VALUES
  ('ciudades', 'Ciudades', 'Utilidades', 'Ciudades de 15 000 habitantes o más por país: nombre, región, coordenadas, población, zona horaria y si es capital. Búsqueda por prefijo sin acentos. Catálogo compilado con la API, sin consultas externas.', 'ciudades', '["pais","q","region","poblacionMinima"]', 'catalogo', '{"nombre":"GeoNames (cities15000)","licencia":"CC BY 4.0","urlTerminos":"https://download.geonames.org/export/dump/readme.txt","atribucion":"Ciudades: GeoNames (CC BY 4.0).","estado":"aprobado","notas":"Ver documentacion/fuentes/ciudades.md. Catálogo estático compilado con scripts/geo/construir-ciudades.ts; sin llamadas a terceros."}', '{"actualizacionMinutos":null,"vigenciaHoras":24,"antiguedadMaximaHoras":8760}', 'publicado', 'visible', 0, 0, 1, '2026-12-19T00:00:00.000Z');
