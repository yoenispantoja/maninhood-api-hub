-- Efemérides por listas: la ficha admite el filtro «tipo» y el colector diario pasa a leer
-- solo la selección de la portada («selected»). Idempotente. Debe coincidir con
-- paquetes/contratos/src/motor/fichas-iniciales.ts (lo comprueba motor.test.ts).
UPDATE fichas_servicio
SET filtros_json = '["dia","mes","tipo","categoria"]',
    descripcion = 'Efemérides de un día del año en una línea: destacadas, acontecimientos, nacimientos, fallecimientos y hechos de Cuba, con enlace al artículo de origen cuando lo hay.'
WHERE id = 'efemerides';
UPDATE fuentes_servicio
SET url = 'https://api.wikimedia.org/feed/v1/wikipedia/es/onthisday/selected'
WHERE id = 'wikipedia-onthisday-es';
