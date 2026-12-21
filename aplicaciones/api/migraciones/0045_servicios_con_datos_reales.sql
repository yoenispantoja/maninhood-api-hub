-- Efemérides (Wikipedia), divisas (oficial-cuba, Banco Central de Cuba) y noticias (fuentes
-- aprobadas) sirven datos reales: se retira la marca «datos de prueba» de sus fichas. El
-- mercado internacional de divisas sigue sin fuente y responde 503; nunca se inventan tasas.
-- La fuente de divisas pasa a «aprobado» porque la única que se sirve (BCC) lo está: sin eso la
-- regla de publicación (fuente externa sin aprobar solo puede ser dato de prueba) lo impediría.
-- Idempotente. Debe coincidir con paquetes/contratos/src/motor/fichas-iniciales.ts (lo comprueba motor.test.ts).
UPDATE fichas_servicio SET datos_prueba = 0 WHERE id IN ('efemerides', 'divisas', 'noticias');
UPDATE fichas_servicio
SET fuente_json = '{"nombre":"Banco Central de Cuba (oficial-cuba); internacional sin fuente aprobada","licencia":"Por verificar","urlTerminos":"https://www.bc.gob.cu/terminos","atribucion":"Banco Central de Cuba","estado":"aprobado","notas":"oficial-cuba: fuente del BCC aprobada por Yoenis el 19/12/2026 asumiendo el riesgo de sus términos (ver documentacion/fuentes/divisas.md). El mercado internacional no tiene fuente y responde 503: nunca se sirven tasas inventadas."}'
WHERE id = 'divisas';
