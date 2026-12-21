-- /v1/marcadores sustituye a /v1/deportes (nunca se publicó): el deporte se reparte en servicios con fuentes y
-- ritmos distintos (marcadores mundiales, estadísticas del béisbol cubano, noticias deportivas).
-- Se retira primero todo lo colgado de «deportes»; las filas de auditoría se conservan.
DELETE FROM permisos_clave WHERE servicio_id = 'deportes';
DELETE FROM ejecuciones WHERE servicio_id = 'deportes';
DELETE FROM incidencias WHERE servicio_id = 'deportes';
DELETE FROM fuentes_servicio WHERE servicio_id = 'deportes';
DELETE FROM fichas_servicio WHERE id = 'deportes';
DELETE FROM servicios WHERE id = 'deportes';

-- Servicio en pruebas (404 en público). Debe coincidir con paquetes/contratos/src/motor/fichas-iniciales.ts.
INSERT OR IGNORE INTO servicios (id, estado, licencia_estado) VALUES ('marcadores', 'pendiente', 'pendiente');

INSERT INTO fichas_servicio (id, nombre, dominio, descripcion, contrato, filtros_json, origen, fuente_json, frescura_json,
  ciclo, visibilidad, widget, datos_prueba, unidades, actualizado_en) VALUES
  ('marcadores', 'Marcadores', 'Entretenimiento', 'Partidos y resultados de varios deportes en el mundo, incluidos los que se juegan ahora: fútbol europeo, NBA, MLB y NFL. Equipos, marcador, estado y hora UTC. Un marcador desconocido es null, nunca 0-0. Datos voluntarios que pueden retrasarse: no son tiempo real ni oficiales.', 'marcadores',
   '["deporte","competicion","estado","fecha","desde","hasta","equipo"]', 'externa',
   '{"nombre":"OpenLigaDB y balldontlie","licencia":"OpenLigaDB: ODbL 1.0 (uso comercial y redistribución con atribución; compartir igual en bases derivadas). balldontlie: términos §6 (caché, distribución y API competidoras permitidas)","urlTerminos":"https://www.openligadb.de/lizenz","atribucion":"Datos de OpenLigaDB (www.openligadb.de), licenciados bajo ODbL 1.0; balldontlie (www.balldontlie.io)","estado":"pendiente","notas":"Fuentes sin aprobar: solo las aprueba Yoenis. Ver documentacion/fuentes/marcadores.md."}',
   '{"actualizacionMinutos":15,"vigenciaHoras":12,"antiguedadMaximaHoras":72}',
   'en_pruebas', 'proximamente', 0, 0, 1, '2026-12-21T00:00:00.000Z');

-- Fuentes en «pendiente»: el colector no lee nada hasta que Yoenis las apruebe en /admin.
-- Las URL son la base de lectura (el colector solo añade rutas que él mismo construye).
INSERT OR IGNORE INTO fuentes_servicio (id, servicio_id, rol, nombre, url, url_sitio, url_terminos, formato, licencia, atribucion, notas_terminos, estado, actualizado_en) VALUES
  ('openligadb-marcadores', 'marcadores', 'principal', 'OpenLigaDB (fútbol europeo)', 'https://api.openligadb.de/getmatchdata/bl1', 'https://www.openligadb.de/', 'https://www.openligadb.de/nutzungsbedingungen', 'json',
   'ODbL 1.0 (Open Database License)', 'Datos de OpenLigaDB (www.openligadb.de), licenciados bajo ODbL 1.0',
   'Licencia ODbL 1.0 (https://www.openligadb.de/lizenz): uso comercial y redistribución permitidos con atribución; compartir igual si se redistribuye una base modificada (este servicio declara en cada respuesta que sus datos derivados se ofrecen bajo ODbL). Condiciones de la API: consultar getlastchangedate antes de descargar, como mucho 1 petición cada 30–60 s por liga, con jitter y backoff ante 429/5xx, caché central y User-Agent descriptivo. Datos de voluntarios: pueden retrasarse; no se llaman «tiempo real» ni oficiales. Ver documentacion/fuentes/marcadores.md.',
   'pendiente', '2026-12-21T00:00:00.000Z'),
  ('balldontlie-marcadores', 'marcadores', 'principal', 'balldontlie (NBA, MLB y NFL)', 'https://api.balldontlie.io/v1/games', 'https://www.balldontlie.io/', 'https://www.balldontlie.io/terms', 'json',
   'Términos de balldontlie, sección 6 (caché, distribución y API competidoras permitidas; sin atribución obligatoria)', 'Datos de balldontlie (www.balldontlie.io)',
   'Sección 6 de los términos: permite conservar, redistribuir y vender los datos y construir API derivadas, también comerciales. Los derechos de terceros (ligas y equipos) quedan fuera: no se publican escudos ni logos. Plan gratuito: clave obligatoria (secreto CLAVE_BALLDONTLIE, nunca en el repositorio) y 5 peticiones por minuto; Games gratis en NBA, MLB y NFL (NHL exige plan de pago: no se usa). Sin clave la fuente se omite con aviso. Ver documentacion/fuentes/marcadores.md.',
   'pendiente', '2026-12-21T00:00:00.000Z');
