-- /v1/noticias-deportes: titulares deportivos en español. No recopila por su cuenta: lee la categoría «deportes»
-- de la edición de /v1/noticias y añade el deporte al servir. Servicio en pruebas (404 en público).
-- Debe coincidir con paquetes/contratos/src/motor/fichas-iniciales.ts.
INSERT OR IGNORE INTO servicios (id, estado, licencia_estado) VALUES ('noticias-deportes', 'pendiente', 'pendiente');

INSERT INTO fichas_servicio (id, nombre, dominio, descripcion, contrato, filtros_json, origen, fuente_json, frescura_json,
  ciclo, visibilidad, widget, datos_prueba, unidades, actualizado_en) VALUES
  ('noticias-deportes', 'Noticias de deportes', 'Actualidad', 'Titulares deportivos en español de las fuentes aprobadas de Noticias, con filtro por deporte (béisbol, fútbol, baloncesto, boxeo, tenis, atletismo, otros): titular, resumen breve del propio feed y enlace al original.', 'noticias-deportes',
   '["deporte","fuente","etiqueta","fecha","q"]', 'recopilacion',
   '{"nombre":"Registro de fuentes de noticias","licencia":"Según cada fuente (ver registro de fuentes)","urlTerminos":null,"atribucion":"Cada noticia enlaza al original e indica su fuente","estado":"pendiente","notas":"Comparte las fuentes aprobadas de Noticias; las nuevas fuentes deportivas nacen pendientes. Ver documentacion/fuentes/noticias-deportes.md."}',
   '{"actualizacionMinutos":120,"vigenciaHoras":6,"antiguedadMaximaHoras":24}',
   'en_pruebas', 'proximamente', 0, 0, 1, '2026-12-21T00:00:00.000Z');

-- Fuentes deportivas candidatas, revisadas el 21/12/2026 (robots.txt y términos leídos ese día). Todas nacen
-- «pendiente»: solo Yoenis las aprueba. Alimentarían también /v1/noticias (categoría deportes), igual que el resto.
INSERT OR IGNORE INTO fuentes_noticias (id, nombre, editor, url_feed, url_sitio, url_terminos, formato, idioma, categorias_json, etiquetas_json,
  uso_permitido, permite_imagen, frecuencia_minutos, notas_terminos, estado, recomendacion, terminos_verificados_en, actualizado_en) VALUES
  ('jit', 'JIT', 'JIT (jit.cu)', 'https://www.jit.cu/feed/', 'https://www.jit.cu/', NULL, 'rss', 'es', '["deportes"]', '[]', 'titular_enlace', 0, 120,
   'Revisado el 21/12/2026. robots.txt permite todo (sin Disallow). Feed RSS estándar de WordPress que redirige de /feed a /feed/ (10 titulares, categorías como Béisbol). No se encontró página de términos ni aviso legal (la portada no la enlaza y /aviso-legal responde 404): sin licencia de reutilización escrita. Mostrar solo titular con enlace y crédito; decisión de Yoenis.',
   'pendiente', 'con_reservas', '2026-12-21', '2026-12-21T00:00:00.000Z'),
  ('playoff-magazine', 'Play-Off Magazine', 'Play-Off Magazine (La Habana)', 'https://playoffmagazine.com/feed/', 'https://playoffmagazine.com/', 'https://playoffmagazine.com/politica-de-privacidad/', 'rss', 'es', '["deportes"]', '[]', 'titular_enlace', 0, 120,
   'Revisado el 21/12/2026. robots.txt solo cierra /wp-admin/. Feed RSS de WordPress en https://playoffmagazine.com/feed/ (www redirige al dominio sin www). Su política dice que la reproducción y publicación de sus contenidos solo se permiten para uso personal y sin ánimo de lucro: no encaja con un producto comercial. No aprobar sin permiso escrito.',
   'pendiente', 'no_recomendada', '2026-12-21', '2026-12-21T00:00:00.000Z'),
  ('espn-co', 'ESPN Colombia', 'ESPN Enterprises (Disney)', 'https://www.espn.com.co/espn/rss/news', 'https://www.espn.com.co/', 'https://disneytermsofuse.com/spanish/', 'rss', 'es', '["deportes"]', '[]', 'titular_enlace', 0, 120,
   'Revisado el 21/12/2026. El feed responde (RSS con ttl de 30 min) y robots.txt no cierra /espn/rss/, pero los términos de uso de Disney prohíben recopilar o construir bases de datos de su contenido por medios automatizados, salvo el índice de buscadores. No hay licencia de redistribución. No aprobar sin permiso escrito.',
   'pendiente', 'no_recomendada', '2026-12-21', '2026-12-21T00:00:00.000Z');
