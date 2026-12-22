-- 22/12/2026: Yoenis aprueba las fuentes deportivas (OpenLigaDB, ZonaDeStrike con referencia a la
-- Federación Cubana de Béisbol, y JIT) y pide mostrar los servicios de deportes.
-- Marcadores y noticias de deportes se publican; béisbol cubano espera a su primera ingesta.
UPDATE fuentes_servicio SET estado = 'aprobado', actualizado_en = '2026-12-22T00:00:00.000Z'
WHERE id IN ('openligadb-marcadores', 'zonadestrike-beisbol');
UPDATE fuentes_noticias SET estado = 'aprobado' WHERE id = 'jit';
UPDATE fichas_servicio SET fuente_json = json_set(fuente_json, '$.estado', 'aprobado'), actualizado_en = '2026-12-22T00:00:00.000Z'
WHERE id IN ('marcadores', 'noticias-deportes', 'beisbol-cubano');
UPDATE fichas_servicio SET ciclo = 'publicado' WHERE id IN ('marcadores', 'noticias-deportes') AND ciclo = 'en_pruebas';

-- Claves de prueba existentes (staging: stg-aplicacion; local: dev-aplicacion).
INSERT OR IGNORE INTO permisos_clave (clave_id, servicio_id)
SELECT c.id, s.id FROM claves_api c CROSS JOIN servicios s
WHERE c.id IN ('stg-clave-privada', 'stg-clave-publica', 'dev-clave-privada', 'dev-clave-publica')
  AND s.id IN ('marcadores', 'noticias-deportes', 'beisbol-cubano');
