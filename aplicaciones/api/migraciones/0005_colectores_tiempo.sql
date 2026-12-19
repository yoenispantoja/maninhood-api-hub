-- Colectores de servicios (tiempo y siguientes). Migración aditiva.
-- 1) Registro de fuentes por servicio: igual que `fuentes_noticias`, toda fuente nace
--    «pendiente» y el recolector solo lee las «aprobado». Aprobar es una acción del
--    operador tras revisar los términos de uso; el propio registro no concede permiso.
-- 2) Ficha de /v1/tiempo (en pruebas hasta que Yoenis apruebe MET Norway).

CREATE TABLE fuentes_servicio (
  id TEXT PRIMARY KEY,
  servicio_id TEXT NOT NULL REFERENCES servicios(id),
  rol TEXT NOT NULL CHECK (rol IN ('principal', 'respaldo', 'cotejo', 'enlace')),
  nombre TEXT NOT NULL,
  url TEXT NOT NULL,                      -- base de lectura; el adaptador solo añade lo que él conoce
  url_sitio TEXT NOT NULL,                -- enlace de atribución
  url_terminos TEXT,
  formato TEXT NOT NULL CHECK (formato IN ('json', 'html', 'enlace')),
  licencia TEXT NOT NULL,
  atribucion TEXT NOT NULL,
  notas_terminos TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL CHECK (estado IN ('pendiente', 'aprobado', 'rechazado', 'pausado')),
  es_ejemplo INTEGER NOT NULL DEFAULT 0,  -- fixtures locales; nunca válidas fuera de MODO local
  robots TEXT NOT NULL DEFAULT 'sin_comprobar' CHECK (robots IN ('sin_comprobar', 'permitido', 'bloqueado', 'error')),
  robots_comprobado_en TEXT,
  lecturas_json TEXT NOT NULL DEFAULT '{}', -- por clave de lectura: ETag, Last-Modified y Expires (lectura condicional)
  ultima_lectura_en TEXT,
  actualizado_en TEXT NOT NULL
);
CREATE INDEX idx_fuentes_servicio ON fuentes_servicio(servicio_id, estado);

INSERT OR IGNORE INTO servicios (id, estado, licencia_estado) VALUES ('tiempo', 'pendiente', 'pendiente');

-- Debe coincidir con paquetes/contratos/src/motor/fichas-iniciales.ts (lo comprueba motor.test.ts).
INSERT INTO fichas_servicio (id, nombre, dominio, descripcion, contrato, filtros_json, origen, fuente_json, frescura_json,
  ciclo, visibilidad, widget, datos_prueba, unidades, actualizado_en) VALUES
  ('tiempo', 'Tiempo', 'Clima', 'Pronóstico de las próximas 24 o 48 horas para un catálogo de ciudades: mínima, máxima, lluvia y descripción en español.', 'tiempo', '["ciudadId","dias","unidades"]', 'externa', '{"nombre":"MET Norway · Locationforecast 2.0","licencia":"CC BY 4.0","urlTerminos":"https://api.met.no/doc/TermsOfService","atribucion":"Datos meteorológicos de MET Norway (CC BY 4.0)","estado":"pendiente","notas":"Ver documentacion/fuentes/tiempo.md. Exige agente identificable, respetar Expires y lectura condicional. Pendiente de aprobar en /admin."}', '{"actualizacionMinutos":180,"vigenciaHoras":6,"antiguedadMaximaHoras":24}', 'en_pruebas', 'proximamente', 0, 0, 1, '2026-12-19T00:00:00.000Z');

INSERT INTO fuentes_servicio (id, servicio_id, rol, nombre, url, url_sitio, url_terminos, formato, licencia, atribucion, notas_terminos, estado, actualizado_en) VALUES
  ('met-no-locationforecast', 'tiempo', 'principal', 'MET Norway · Locationforecast 2.0 (compact)', 'https://api.met.no/weatherapi/locationforecast/2.0/compact', 'https://api.met.no/', 'https://api.met.no/doc/TermsOfService', 'json', 'CC BY 4.0', 'Datos meteorológicos de MET Norway (CC BY 4.0)', 'Sin clave. Condiciones citadas por la referencia de Chismecitos: agente de usuario identificable con contacto, respetar la cabecera Expires (≥ 1 h entre lecturas), lectura condicional con If-Modified-Since, atribución. Licencia CC BY 4.0 (uso comercial permitido con crédito). Por confirmar leyendo los términos actuales antes de aprobar.', 'pendiente', '2026-12-19T00:00:00.000Z');
