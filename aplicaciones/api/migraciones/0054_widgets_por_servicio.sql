-- Todos los servicios publicados tienen widget. Idempotente. Debe coincidir con
-- paquetes/contratos/src/motor/fichas-iniciales.ts (lo comprueba motor.test.ts).
UPDATE fichas_servicio
SET widget = 1
WHERE id IN ('tiempo', 'noticias', 'apagones', 'horoscopo', 'paises', 'ciudades', 'codigos-postales');
