-- Motor de servicios (documentacion/guias/motor-de-servicios.md). Migración aditiva:
-- no reescribe tablas existentes. La ficha de servicio pasa a ser la fuente única
-- de verdad del ciclo de vida; `servicios.estado` queda obsoleto y solo se
-- conserva por las claves foráneas (permisos_clave, ejecuciones, incidencias).

CREATE TABLE fichas_servicio (
  id TEXT PRIMARY KEY REFERENCES servicios(id),
  nombre TEXT NOT NULL,
  dominio TEXT NOT NULL,
  descripcion TEXT NOT NULL,
  contrato TEXT NOT NULL,                -- id del contrato Zod en paquetes/contratos
  filtros_json TEXT NOT NULL,            -- filtros públicos habilitados
  origen TEXT NOT NULL CHECK (origen IN ('catalogo', 'calculo', 'externa', 'recopilacion')),
  fuente_json TEXT NOT NULL,             -- ficha de fuente: licencia, términos, atribución, estado
  frescura_json TEXT NOT NULL,
  ciclo TEXT NOT NULL CHECK (ciclo IN ('borrador', 'en_pruebas', 'publicado', 'pausado')),
  visibilidad TEXT NOT NULL CHECK (visibilidad IN ('oculto', 'proximamente', 'visible')),
  widget INTEGER NOT NULL,
  datos_prueba INTEGER NOT NULL,
  unidades INTEGER NOT NULL,
  actualizado_en TEXT NOT NULL
);

-- Servicios nuevos: fila mínima en `servicios` para las claves foráneas.
INSERT OR IGNORE INTO servicios (id, estado, licencia_estado) VALUES
  ('noticias', 'pendiente', 'pendiente'),
  ('frases', 'pendiente', 'pendiente'),
  ('refranes', 'pendiente', 'pendiente'),
  ('horoscopo', 'pendiente', 'pendiente'),
  ('santoral', 'pendiente', 'pendiente'),
  ('cuenta-regresiva', 'pendiente', 'pendiente');

-- Fichas iniciales: deben coincidir con paquetes/contratos/src/motor/fichas-iniciales.ts
-- (lo comprueba aplicaciones/api/pruebas/motor.test.ts).
INSERT INTO fichas_servicio (id, nombre, dominio, descripcion, contrato, filtros_json, origen, fuente_json, frescura_json,
  ciclo, visibilidad, widget, datos_prueba, unidades, actualizado_en) VALUES
  ('hora', 'Hora mundial', 'Utilidades', 'Hora actual en hasta 4 zonas horarias IANA, calculada al momento. Fuente: base de datos de zonas IANA del entorno de ejecución.', 'hora', '["zonas"]', 'calculo', '{"nombre":"Base de datos de zonas horarias IANA","licencia":"Dominio público","urlTerminos":"https://www.iana.org/time-zones","atribucion":"Base de datos de zonas horarias IANA incluida en el entorno de ejecución","estado":"aprobado","notas":"Cálculo local con Intl; sin llamadas a terceros."}', '{"actualizacionMinutos":null,"vigenciaHoras":1,"antiguedadMaximaHoras":1}', 'publicado', 'visible', 1, 0, 1, '2026-12-18T00:00:00.000Z'),
  ('efemerides', 'Efemérides', 'Calendario', 'Acontecimientos de un día del año desde el catálogo precargado, con filtro por categoría.', 'efemerides', '["dia","mes","categoria"]', 'catalogo', '{"nombre":"Catálogo propio de efemérides","licencia":"Por decidir","urlTerminos":null,"atribucion":"","estado":"pendiente","notas":"Solo hay un fixture de prueba (22/07). Candidata a revisar: Wikimedia (licencia y atribución por verificar)."}', '{"actualizacionMinutos":null,"vigenciaHoras":8760,"antiguedadMaximaHoras":17520}', 'en_pruebas', 'visible', 1, 1, 1, '2026-12-18T00:00:00.000Z'),
  ('divisas', 'Divisas', 'Economía', 'Tipos de cambio informativos del mercado internacional (referencia EUR). No es una cotización operativa.', 'divisas', '["base","monedas","mercado"]', 'externa', '{"nombre":"Banco Central de Cuba / Banco Central Europeo (candidatas)","licencia":"Por verificar","urlTerminos":null,"atribucion":"","estado":"pendiente","notas":"Ver documentacion/fuentes/divisas.md. Hasta aprobar la fuente solo se publican tasas sintéticas (fixture)."}', '{"actualizacionMinutos":240,"vigenciaHoras":36,"antiguedadMaximaHoras":120}', 'en_pruebas', 'visible', 1, 1, 1, '2026-12-18T00:00:00.000Z'),
  ('noticias', 'Noticias', 'Actualidad', 'Titulares de Cuba, deportes e internacional recopilados de feeds públicos aprobados: titular, resumen breve del propio feed y enlace al original.', 'noticias', '["categoria","fuente","etiqueta","fecha","q"]', 'recopilacion', '{"nombre":"Registro de fuentes de noticias","licencia":"Según cada fuente (ver registro de fuentes)","urlTerminos":null,"atribucion":"Cada noticia enlaza al original e indica su fuente","estado":"pendiente","notas":"Solo las fuentes con estado «aprobado» alimentan las ediciones publicadas."}', '{"actualizacionMinutos":60,"vigenciaHoras":3,"antiguedadMaximaHoras":24}', 'borrador', 'proximamente', 0, 1, 1, '2026-12-18T00:00:00.000Z'),
  ('frases', 'Frases', 'Cultura', 'Frases célebres de dominio público o con autorización, por categoría.', 'frases', '["categoria"]', 'catalogo', '{"nombre":"Catálogo propio de frases","licencia":"Por decidir","urlTerminos":null,"atribucion":"","estado":"pendiente","notas":"Candidata: colecciones de dominio público (autores fallecidos hace más de 70/80 años). Revisar antes de importar."}', '{"actualizacionMinutos":null,"vigenciaHoras":8760,"antiguedadMaximaHoras":17520}', 'borrador', 'oculto', 0, 0, 1, '2026-12-18T00:00:00.000Z'),
  ('refranes', 'Refranes', 'Cultura', 'Refranes tradicionales en español, por categoría.', 'refranes', '["categoria"]', 'catalogo', '{"nombre":"Catálogo propio de refranes","licencia":"Por decidir","urlTerminos":null,"atribucion":"","estado":"pendiente","notas":"Refranero tradicional (dominio público). Candidata a revisar: refranero del Centro Virtual Cervantes (no copiar sin permiso)."}', '{"actualizacionMinutos":null,"vigenciaHoras":8760,"antiguedadMaximaHoras":17520}', 'borrador', 'oculto', 0, 0, 1, '2026-12-18T00:00:00.000Z'),
  ('horoscopo', 'Horóscopo', 'Entretenimiento', 'Texto diario por signo, de redacción propia y etiquetado como entretenimiento.', 'horoscopo', '["signo","fecha"]', 'catalogo', '{"nombre":"Redacción propia","licencia":"Por decidir","urlTerminos":null,"atribucion":"","estado":"pendiente","notas":"Solo texto propio o autorizado."}', '{"actualizacionMinutos":null,"vigenciaHoras":24,"antiguedadMaximaHoras":48}', 'borrador', 'proximamente', 0, 0, 1, '2026-12-18T00:00:00.000Z'),
  ('santoral', 'Santoral', 'Calendario', 'Santos del día según el calendario tradicional, indicando la tradición de referencia.', 'santoral', '["dia","mes"]', 'catalogo', '{"nombre":"Catálogo propio de santoral","licencia":"Por decidir","urlTerminos":null,"atribucion":"","estado":"pendiente","notas":"Candidata: Martirologio Romano (verificar derechos de la edición usada)."}', '{"actualizacionMinutos":null,"vigenciaHoras":8760,"antiguedadMaximaHoras":17520}', 'borrador', 'oculto', 0, 0, 1, '2026-12-18T00:00:00.000Z'),
  ('cuenta-regresiva', 'Cuenta regresiva', 'Calendario', 'Tiempo que falta para fechas señaladas de un catálogo verificado, calculado al momento.', 'cuenta-regresiva', '["eventoId"]', 'catalogo', '{"nombre":"Catálogo propio de fechas","licencia":"Por decidir","urlTerminos":null,"atribucion":"","estado":"pendiente","notas":"Fechas verificadas con fuentes oficiales."}', '{"actualizacionMinutos":null,"vigenciaHoras":8760,"antiguedadMaximaHoras":17520}', 'borrador', 'oculto', 0, 0, 1, '2026-12-18T00:00:00.000Z');

-- Bases ya existentes (staging): se respeta el estado operativo que tuvieran.
UPDATE fichas_servicio SET ciclo = 'publicado'
  WHERE id IN (SELECT id FROM servicios WHERE estado = 'activo') AND id IN ('efemerides', 'divisas');
UPDATE fichas_servicio SET ciclo = 'pausado'
  WHERE id IN (SELECT id FROM servicios WHERE estado = 'suspendido');

-- Registro de fuentes de recopilación (feeds públicos). Solo «aprobado» alimenta ediciones.
CREATE TABLE fuentes_noticias (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  editor TEXT NOT NULL,
  url_feed TEXT NOT NULL UNIQUE,
  url_sitio TEXT NOT NULL,
  url_terminos TEXT,
  formato TEXT NOT NULL CHECK (formato IN ('auto', 'rss', 'atom', 'jsonfeed')),
  idioma TEXT NOT NULL,
  categorias_json TEXT NOT NULL,
  etiquetas_json TEXT NOT NULL,
  uso_permitido TEXT NOT NULL CHECK (uso_permitido IN ('titular_enlace', 'titular_enlace_resumen')),
  permite_imagen INTEGER NOT NULL DEFAULT 0,
  frecuencia_minutos INTEGER NOT NULL,
  notas_terminos TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL CHECK (estado IN ('pendiente', 'aprobado', 'rechazado', 'pausado')),
  es_ejemplo INTEGER NOT NULL DEFAULT 0,  -- fixtures locales; nunca válidas fuera de MODO local
  robots TEXT NOT NULL DEFAULT 'sin_comprobar' CHECK (robots IN ('sin_comprobar', 'permitido', 'bloqueado', 'error')),
  robots_comprobado_en TEXT,
  etag TEXT,                             -- lectura condicional (If-None-Match)
  ultima_modificacion TEXT,              -- lectura condicional (If-Modified-Since)
  ultima_lectura_en TEXT,
  actualizado_en TEXT NOT NULL
);
CREATE INDEX idx_fuentes_estado ON fuentes_noticias(estado);

-- Reglas transparentes de clasificación (palabras clave o fuente → categoría/etiqueta) y exclusiones.
CREATE TABLE reglas_clasificacion (
  id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('palabra', 'fuente', 'exclusion')),
  valor TEXT NOT NULL,                   -- alternativas separadas por «|»; «*» final = prefijo
  categoria TEXT,                        -- NULL solo en reglas de exclusión
  etiqueta TEXT,
  peso INTEGER NOT NULL,
  activa INTEGER NOT NULL DEFAULT 1,
  UNIQUE (tipo, valor, categoria)
);

-- Conjunto de trabajo privado de la recopilación: solo titular, resumen breve,
-- enlace y metadatos (nunca el artículo). Retención 7 días. La API pública
-- nunca lee esta tabla: sirve ediciones ya publicadas en KV. Se guarda en D1 y
-- no en KV porque las escrituras KV del plan gratuito (1.000/día) se reservan
-- para las ediciones.
CREATE TABLE noticias_recopiladas (
  id TEXT PRIMARY KEY,                   -- SHA-256 (hex, 16 primeros) del enlace canónico
  fuente_id TEXT NOT NULL REFERENCES fuentes_noticias(id),
  titulo TEXT NOT NULL,
  resumen TEXT,
  enlace TEXT NOT NULL,
  fecha_publicacion TEXT NOT NULL,
  idioma TEXT NOT NULL,
  etiquetas_json TEXT NOT NULL DEFAULT '[]',
  imagen TEXT,
  recopilada_en TEXT NOT NULL
);
CREATE INDEX idx_noticias_fecha ON noticias_recopiladas(fecha_publicacion);
CREATE INDEX idx_noticias_fuente ON noticias_recopiladas(fuente_id, fecha_publicacion);

-- Registro de lecturas por fuente (las ejecuciones generales siguen en `ejecuciones`).
CREATE TABLE ejecuciones_fuente (
  id TEXT PRIMARY KEY,
  fuente_id TEXT NOT NULL,
  modo TEXT NOT NULL CHECK (modo IN ('ciclo', 'manual', 'prueba')),
  inicio TEXT NOT NULL,
  fin TEXT NOT NULL,
  resultado TEXT NOT NULL,               -- correcta | sin_cambios | error | bloqueada_robots
  leidos INTEGER NOT NULL DEFAULT 0,
  aceptados INTEGER NOT NULL DEFAULT 0,
  rechazados INTEGER NOT NULL DEFAULT 0,
  llamadas INTEGER NOT NULL DEFAULT 0,
  error_sanitizado TEXT
);
CREATE INDEX idx_ejecuciones_fuente ON ejecuciones_fuente(fuente_id, inicio);

CREATE INDEX idx_auditoria_fecha ON eventos_auditoria(fecha);

-- Reglas iniciales (editables desde /admin), adaptadas de las reglas sin IA de
-- Chismecitos (documentacion/fuentes/referencia-chismecitos.md). Peso 3 = indicio fuerte.
INSERT INTO reglas_clasificacion (id, tipo, valor, categoria, etiqueta, peso) VALUES
  ('r-excluir', 'exclusion', 'horóscopo|chollo|chollos|cupón|cupones|permanencia|contenido patrocinado', NULL, NULL, 1),
  ('r-migracion', 'palabra', 'ice|tps|i-220a|asilo|visado|visa|parole|deportaci*|inmigra*|migrante*|frontera', 'migracion', NULL, 3),
  ('r-beisbol', 'palabra', 'béisbol|pelotero*|grandes ligas|mlb|yankees|dodgers|jonrón|jonrones|alazanes|serie nacional|pelota cubana', 'deportes', 'beisbol', 3),
  ('r-futbol', 'palabra', 'fútbol|futbolista*|champions|laliga|libertadores|barcelona|barça|real madrid|atlético de madrid|mundial de clubes', 'deportes', 'futbol', 3),
  ('r-mas-deportes', 'palabra', 'nba|baloncesto|básquet|tenis|f1|fórmula 1|motogp|boxeo|atletismo|voleibol|ciclismo', 'deportes', 'mas-deportes', 3),
  ('r-deporte-generico', 'palabra', 'olímpico*|campeonato|medalla*|selección nacional', 'deportes', NULL, 2),
  ('r-cuba', 'palabra', 'cuba|cubano*|cubana*|la habana|santiago de cuba|matanzas|holguín|camagüey|pinar del río|cienfuegos|villa clara|granma', 'cuba', NULL, 3),
  ('r-apagones', 'palabra', 'apagón|apagones|unión eléctrica|termoeléctrica*|déficit de generación', 'cuba', 'apagones', 3),
  ('r-internacional', 'palabra', 'alemania|gaza|israel|ucrania|rusia|china|onu|otan|unión europea', 'internacional', NULL, 2),
  ('r-economia', 'palabra', 'dólar|inflación|precios|tasa de cambio|mipyme*|economía|salario*|mlc', 'economia', NULL, 2),
  ('r-tecnologia', 'palabra', 'tecnología|internet|ciberseguridad|inteligencia artificial|software|android|iphone|etecsa', 'tecnologia', NULL, 2),
  ('r-farandula', 'palabra', 'reguetón|reguetonero*|influencer*|famoso*|farándula|telenovela', 'farandula', NULL, 2),
  ('r-cultura', 'palabra', 'música|cine|teatro|literatura|festival|concierto*|museo', 'cultura', NULL, 2),
  ('r-salud', 'palabra', 'salud|hospital*|dengue|chikungunya|vacuna*|medicamento*', 'salud', NULL, 2),
  ('r-ciencia', 'palabra', 'científico*|investigación|nasa|astronomía', 'ciencia', NULL, 2);
