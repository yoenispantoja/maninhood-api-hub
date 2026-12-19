-- Colector de efemérides (Wikipedia «Un día como hoy»). Migración aditiva.
-- 1) La ficha pasa de «catálogo propio» a fuente externa recopilada por el segundo cron.
--    El servicio sigue en_pruebas y la fuente en «pendiente»: aprobarla es decisión de Yoenis
--    (contenido CC BY-SA 4.0 con compartir igual; ver documentacion/fuentes/efemerides.md).
-- 2) Dos fuentes registradas (español y cotejo en inglés), ambas «pendiente».
-- Debe coincidir con paquetes/contratos/src/motor/fichas-iniciales.ts (lo comprueba motor.test.ts).

UPDATE fichas_servicio
SET descripcion = 'Acontecimientos históricos de un día del año recopilados de Wikipedia, con filtro por categoría y enlace al artículo de origen.',
    origen = 'externa',
    fuente_json = '{"nombre":"Wikipedia · Un día como hoy (Wikimedia)","licencia":"CC BY-SA 4.0","urlTerminos":"https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use","atribucion":"Texto de Wikipedia, disponible bajo CC BY-SA 4.0; cada acontecimiento enlaza a su artículo.","estado":"pendiente","notas":"Ver documentacion/fuentes/efemerides.md. Compartir igual: sin aprobar y en pruebas hasta decidir cómo se licencia la salida."}',
    frescura_json = '{"actualizacionMinutos":120,"vigenciaHoras":720,"antiguedadMaximaHoras":9600}'
WHERE id = 'efemerides';

INSERT INTO fuentes_servicio (id, servicio_id, rol, nombre, url, url_sitio, url_terminos, formato, licencia, atribucion, notas_terminos, estado, actualizado_en) VALUES
  ('wikipedia-onthisday-es', 'efemerides', 'principal', 'Wikipedia en español · Un día como hoy (acontecimientos)', 'https://api.wikimedia.org/feed/v1/wikipedia/es/onthisday/events', 'https://es.wikipedia.org/', 'https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use', 'json', 'CC BY-SA 4.0', 'Texto de Wikipedia, disponible bajo CC BY-SA 4.0', 'Texto bajo CC BY-SA 4.0: exige atribución, enlace a la licencia, indicar los cambios y compartir igual. Límite documentado: 200 peticiones/min con User-Agent identificable; el Hub hace como mucho unas pocas al día. Ver documentacion/fuentes/efemerides.md.', 'pendiente', '2026-12-19T00:00:00.000Z'),
  ('wikipedia-onthisday-en', 'efemerides', 'cotejo', 'Wikipedia en inglés · On this day (solo contraste)', 'https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/events', 'https://en.wikipedia.org/', 'https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use', 'json', 'CC BY-SA 4.0', 'Contraste con Wikipedia en inglés (CC BY-SA 4.0); su texto no se publica', 'Solo se compara año y entidad de Wikidata; el texto inglés no se redistribuye. Mismos términos que la edición en español.', 'pendiente', '2026-12-19T00:00:00.000Z');
