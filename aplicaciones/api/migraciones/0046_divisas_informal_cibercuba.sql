-- Mercado informal-cuba de /v1/divisas: referencia informal de USD, EUR y MLC en CUP que publica
-- CiberCuba (https://www.cibercuba.com/tags/cambio-moneda), tomada como hace Chismecitos.
-- Decisión de Yoenis del 21/12/2026: publicar mientras CiberCuba responde la solicitud de permiso.
-- Condiciones: solo gratuito, crédito y enlace en cada respuesta y retirable al instante, de forma
-- independiente del mercado oficial (rechazar o pausar la fuente borra solo informal-cuba).
-- Idempotente. La descripción debe coincidir con paquetes/contratos/src/motor/fichas-iniciales.ts.
INSERT OR IGNORE INTO fuentes_servicio (id, servicio_id, rol, nombre, url, url_sitio, url_terminos, formato, licencia, atribucion, notas_terminos, estado, actualizado_en) VALUES
  ('cibercuba-cambio-informal', 'divisas', 'principal', 'CiberCuba · tasa de cambio informal (etiqueta cambio-moneda)', 'https://www.cibercuba.com/tags/cambio-moneda', 'https://www.cibercuba.com/tags/cambio-moneda', 'https://www.cibercuba.com/politica-de-privacidad', 'html', 'Sin licencia de reutilización (aviso legal de CiberCuba)', 'CiberCuba', 'Aprobada por Yoenis el 21/12/2026 mientras CiberCuba responde la solicitud de permiso; retirar al momento si lo piden. Su aviso legal prohíbe reproducir, extraer o reutilizar contenidos sin autorización: solo se extraen tres cifras (USD, EUR y MLC en CUP) y la fecha de la página, nunca texto editorial. Referencia informal publicada por un medio de comunicación, no una tasa oficial. Solo gratuito, con crédito y enlace en cada respuesta. robots.txt no bloquea la etiqueta; de 2 a 4 lecturas al día con petición condicional. Ver documentacion/fuentes/divisas.md.', 'aprobado', '2026-12-21T00:00:00.000Z');
INSERT OR IGNORE INTO eventos_auditoria (id, actor_id, tipo, objeto_id, fecha, detalles_sanitizados) VALUES
  ('mig0046-cibercuba-cambio-informal', 'migracion', 'fuente-servicio.estado', 'cibercuba-cambio-informal', '2026-12-21T00:00:00.000Z',
   '{"desde":"pendiente","hasta":"aprobado","motivo":"Aprobada por Yoenis el 21/12/2026 mientras CiberCuba responde la solicitud de permiso; retirar al momento si lo piden"}');
UPDATE fichas_servicio
SET descripcion = 'Tipos de cambio informativos: oficial-cuba (por defecto; tasas oficiales del Banco Central de Cuba en CUP por unidad: oficial, publica y especial), informal-cuba (referencia informal publicada por CiberCuba: USD, EUR y MLC en CUP; no es una tasa oficial) e internacional (referencia EUR, sin fuente aprobada: responde 503). No es una cotización operativa.'
WHERE id = 'divisas';
