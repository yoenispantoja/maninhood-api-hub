-- /v1/paises: nuevo servicio de catálogo estático (GeoNames CC BY 4.0 + CLDR), publicado.
-- Debe coincidir con paquetes/contratos/src/motor/fichas-iniciales.ts (lo comprueba motor.test.ts).
INSERT OR IGNORE INTO servicios (id, estado, licencia_estado) VALUES ('paises', 'pendiente', 'pendiente');

INSERT INTO fichas_servicio (id, nombre, dominio, descripcion, contrato, filtros_json, origen, fuente_json, frescura_json,
  ciclo, visibilidad, widget, datos_prueba, unidades, actualizado_en) VALUES
  ('paises', 'Países', 'Utilidades', 'Ficha de cada país: códigos ISO, nombre y capital en español, continente, población, superficie, moneda, idiomas, prefijo telefónico, dominio, zonas horarias y bandera. Catálogo compilado con la API, sin consultas externas.', 'paises', '["codigo","continente","q"]', 'catalogo', '{"nombre":"GeoNames (countryInfo) y Unicode CLDR","licencia":"CC BY 4.0 (GeoNames) y Licencia Unicode v3 (CLDR)","urlTerminos":"https://download.geonames.org/export/dump/readme.txt","atribucion":"Países: GeoNames (CC BY 4.0). Nombres en español: Unicode CLDR.","estado":"aprobado","notas":"Ver documentacion/fuentes/paises.md. Catálogo estático compilado con scripts/geo/construir-paises.ts; sin llamadas a terceros."}', '{"actualizacionMinutos":null,"vigenciaHoras":24,"antiguedadMaximaHoras":8760}', 'publicado', 'visible', 0, 0, 1, '2026-12-19T00:00:00.000Z');
