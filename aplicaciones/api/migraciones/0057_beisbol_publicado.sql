-- 22/12/2026: la Serie Nacional terminó; Yoenis pide publicar béisbol cubano con la última extracción de
-- ZonaDeStrike (cargada con «beisbol:cargar-local -- --staging --temporada-cerrada»).
UPDATE fichas_servicio SET ciclo = 'publicado', visibilidad = 'visible', actualizado_en = '2026-12-22T00:00:00.000Z'
WHERE id = 'beisbol-cubano' AND ciclo = 'en_pruebas';
