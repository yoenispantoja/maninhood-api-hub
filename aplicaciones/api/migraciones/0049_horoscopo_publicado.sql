-- /v1/horoscopo: texto diario por signo, de redacción propia de ManinHood y etiquetado como entretenimiento.
-- Yoenis pidió verlo funcionando el 21/12/2026, así que la ficha pasa de «borrador» a «publicado» en un paso
-- (contenido propio: no hay licencia ni proveedor que verificar, y se retira al instante pausándolo desde /admin).
-- Debe coincidir con paquetes/contratos/src/motor/fichas-iniciales.ts (lo comprueba motor.test.ts).
-- Idempotente y segura si falta alguna fila: los UPDATE no hacen nada sin la ficha y las concesiones
-- solo se insertan para las claves de prueba que existan.
UPDATE fichas_servicio
SET nombre = 'Horóscopo',
    dominio = 'Entretenimiento',
    descripcion = 'Texto diario por signo del zodiaco, de redacción propia y etiquetado como contenido de entretenimiento: ambiente del día, amor, trabajo, ánimo, consejo y color. Se compone en local con fragmentos del proyecto, sin consultas externas.',
    contrato = 'horoscopo',
    filtros_json = '["signo","fecha"]',
    origen = 'calculo',
    fuente_json = '{"nombre":"Redacción propia de ManinHood","licencia":"Contenido propio de ManinHood","urlTerminos":null,"atribucion":"ManinHood","estado":"aprobado","notas":"Aprobado por Yoenis el 21/12/2026. Textos compuestos con fragmentos escritos para el proyecto (ver documentacion/fuentes/horoscopo.md); no los escribe un astrólogo ni se copian de ningún sitio. Sin llamadas a terceros."}',
    frescura_json = '{"actualizacionMinutos":null,"vigenciaHoras":24,"antiguedadMaximaHoras":48}',
    ciclo = 'publicado',
    visibilidad = 'visible',
    widget = 0,
    datos_prueba = 0,
    unidades = 1,
    actualizado_en = '2026-12-21T00:00:00.000Z'
WHERE id = 'horoscopo';

INSERT OR IGNORE INTO eventos_auditoria (id, actor_id, tipo, objeto_id, fecha, detalles_sanitizados)
SELECT 'mig0049-horoscopo-publicado', 'migracion', 'servicio.ciclo', 'horoscopo', '2026-12-21T00:00:00.000Z',
       '{"desde":"borrador","hasta":"publicado","motivo":"Contenido propio de entretenimiento; Yoenis pidió publicarlo el 21/12/2026"}'
WHERE EXISTS (SELECT 1 FROM fichas_servicio WHERE id = 'horoscopo');

-- Claves de prueba existentes (staging: stg-aplicacion; local: dev-aplicacion).
INSERT OR IGNORE INTO permisos_clave (clave_id, servicio_id)
SELECT c.id, s.id FROM claves_api c CROSS JOIN servicios s
WHERE c.id IN ('stg-clave-privada', 'stg-clave-publica', 'dev-clave-privada', 'dev-clave-publica') AND s.id = 'horoscopo';
