-- /v1/divisas usa oficial-cuba por defecto; internacional sigue en el contrato pero responde 503 sin fuente.
-- Debe coincidir con paquetes/contratos/src/motor/fichas-iniciales.ts (lo comprueba motor.test.ts).
UPDATE fichas_servicio
SET descripcion = 'Tipos de cambio informativos: oficial-cuba (por defecto; tasas oficiales del Banco Central de Cuba en CUP por unidad: oficial, publica y especial) e internacional (referencia EUR, sin fuente aprobada: responde 503). No es una cotización operativa.'
WHERE id = 'divisas';
