-- /v1/hora admite cualquier zona IANA (hasta 50), búsqueda por ciudad o país y el listado /v1/hora/zonas.
-- Debe coincidir con paquetes/contratos/src/motor/fichas-iniciales.ts (lo comprueba motor.test.ts).
UPDATE fichas_servicio
SET descripcion = 'Hora actual en cualquier zona horaria IANA (hasta 50 por petición), por zona, ciudad o país, calculada al momento. Incluye el listado /v1/hora/zonas. Fuente: base de datos de zonas IANA del entorno de ejecución.',
    filtros_json = '["zonas","ciudad","pais"]'
WHERE id = 'hora';
