-- /v1/beisbol-cubano: posiciones y estadísticas de la Serie Nacional (origen: web de la Federación Cubana de Béisbol,
-- extraída por ZonaDeStrike, que EMPUJA los datos a la ingesta). Servicio en pruebas (404 en público) y fuente pendiente.
-- Debe coincidir con paquetes/contratos/src/motor/fichas-iniciales.ts.
INSERT OR IGNORE INTO servicios (id, estado, licencia_estado) VALUES ('beisbol-cubano', 'pendiente', 'pendiente');

INSERT INTO fichas_servicio (id, nombre, dominio, descripcion, contrato, filtros_json, origen, fuente_json, frescura_json,
  ciclo, visibilidad, widget, datos_prueba, unidades, actualizado_en) VALUES
  ('beisbol-cubano', 'Béisbol cubano', 'Entretenimiento', 'Posiciones y estadísticas de la Serie Nacional de Béisbol: tabla por grupo, líderes por estadística y bateo, pitcheo y fildeo por jugador. Los datos proceden de la web de la Federación Cubana de Béisbol, extraída por ZonaDeStrike; solo nombre, equipo, posición y estadísticas. Un dato no publicado es null, nunca 0.', 'beisbol-cubano',
   '["grupo","equipo"]', 'externa',
   '{"nombre":"Federación Cubana de Béisbol (beisbolcubano.cu), extraída por ZonaDeStrike","licencia":"Condiciones de uso de beisbolcubano.cu NO revisadas","urlTerminos":"https://www.beisbolcubano.cu/","atribucion":"Estadísticas de la Serie Nacional de Béisbol de Cuba: Federación Cubana de Béisbol (beisbolcubano.cu), recopiladas por ZonaDeStrike","estado":"pendiente","notas":"Fuente sin aprobar: solo la aprueba Yoenis. Ver documentacion/fuentes/beisbol-cubano.md."}',
   '{"actualizacionMinutos":720,"vigenciaHoras":30,"antiguedadMaximaHoras":336}',
   'en_pruebas', 'proximamente', 0, 0, 1, '2026-12-21T00:00:00.000Z');

-- La fuente nace «pendiente»: la ingesta rechaza los envíos (409) hasta que Yoenis la apruebe en /admin.
-- La URL es la de la web de origen; esta API nunca la consulta: ZonaDeStrike empuja los datos.
INSERT OR IGNORE INTO fuentes_servicio (id, servicio_id, rol, nombre, url, url_sitio, url_terminos, formato, licencia, atribucion, notas_terminos, estado, actualizado_en) VALUES
  ('zonadestrike-beisbol', 'beisbol-cubano', 'principal', 'ZonaDeStrike (estadísticas de la Serie Nacional)', 'https://www.beisbolcubano.cu/estadisticas/estadisticas', 'https://www.beisbolcubano.cu/', 'https://www.beisbolcubano.cu/', 'json',
   'Condiciones de uso de beisbolcubano.cu sin revisar', 'Estadísticas de la Serie Nacional de Béisbol de Cuba: Federación Cubana de Béisbol (beisbolcubano.cu), recopiladas por ZonaDeStrike',
   'Origen: sitio web de la Federación Cubana de Béisbol, extraído («scraping») por ZonaDeStrike con su flujo de GitHub Actions, que empuja un JSON firmado (HMAC-SHA256 con fecha y nonce) a /ingesta/beisbol-cubano/{parte}. Esta API no consulta ni a ZonaDeStrike ni a la federación. Los términos de la federación NO se han revisado ni consta permiso de redistribución; ZonaDeStrike debe confirmar el suyo. Solo se publican nombre, equipo, posición y estadísticas: nada de fotos ni datos personales. Ver documentacion/fuentes/beisbol-cubano.md.',
   'pendiente', '2026-12-21T00:00:00.000Z');

-- Nonces de la ingesta firmada: cada envío solo vale una vez dentro de su ventana de fechas (5 min).
CREATE TABLE IF NOT EXISTS ingesta_nonces (
  nonce TEXT PRIMARY KEY,
  expira TEXT NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_ingesta_nonces_expira ON ingesta_nonces (expira);
