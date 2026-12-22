-- Completa 0055: notas de fuente y visibilidad iguales a las fichas iniciales del contrato.
UPDATE fichas_servicio SET fuente_json = json_set(fuente_json, '$.notas', 'Aprobada por Yoenis el 22/12/2026. Ver documentacion/fuentes/' || id || '.md.')
WHERE id IN ('marcadores', 'noticias-deportes', 'beisbol-cubano');
UPDATE fichas_servicio SET visibilidad = 'visible' WHERE id IN ('marcadores', 'noticias-deportes');
