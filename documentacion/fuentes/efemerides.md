# Ficha de fuente: efemérides (`/v1/efemerides`)

| Campo | Valor |
|---|---|
| Fuente principal | Wikipedia en español, Feed API «onthisday» (`events`) de Wikimedia |
| URL | `https://api.wikimedia.org/feed/v1/wikipedia/es/onthisday/events/MM/DD` |
| Cotejo | Misma ruta con `en`: solo se compara año y entidad de Wikidata; su texto no se publica |
| Términos consultados (19/12/2026) | Condiciones de Uso de la Fundación Wikimedia (secciones 7, 4 y 12), límites de la API (mediawiki.org, Wikimedia APIs/Rate limits), texto legal de CC BY-SA 4.0 |
| Licencia | **CC BY-SA 4.0** (texto de Wikipedia) |
| Estado | **aprobado por Yoenis el 19/12/2026** (migración `0023`, auditoría actor `migracion`); el servicio sigue `en_pruebas` |
| Fuente real probada | **No**: el colector solo se ha ejecutado contra fixtures; no se ha llamado a Wikimedia desde el recolector |

## Decisión de Yoenis (19/12/2026)

Se usa Wikipedia tal cual por ahora (atribución y enlace a la licencia CC BY-SA 4.0 en cada respuesta, más el enlace al artículo en cada elemento) y el compartir igual se **revisará al decidir los planes de pago**. Las dos fuentes pasan a `aprobado` en la migración `0023`; `metadatos.fuentes[].atribucion` incluye «CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/)» (lo comprueban las pruebas).

## Veredicto de licencia (análisis previo)

Lo que permite: uso comercial y redistribución, también por API, con atribución. Las Condiciones de Uso admiten el acceso automatizado mientras no sea abusivo ni sobrepase los límites; la API pide un `User-Agent` identificable con contacto (ya lo envía el recolector) y respetar `Retry-After`. El límite documentado es de 200 peticiones por minuto para bots con agente conforme; el Hub hace unas 8 al día. Para un volumen comercial alto, Wikimedia remite a Wikimedia Enterprise.

Lo que obliga (CC BY-SA 4.0):

1. **Atribución**: crédito, enlace a la licencia y enlace al artículo. Cada elemento lleva `enlace` al artículo de es.wikipedia.org y `metadatos.fuentes` declara «Texto de Wikipedia, disponible bajo CC BY-SA 4.0».
2. **Indicar los cambios**: el Hub selecciona, recorta (descripción ≤ 650 caracteres) y clasifica por categoría. Debe constar en la documentación pública.
3. **Compartir igual**: lo derivado debe ofrecerse bajo la misma licencia (o una compatible) y **sin restricciones adicionales**.

**Problema**: el punto 3 choca con una API con claves, cuotas y, en el futuro, planes de pago: los términos del Hub no pueden impedir que un cliente reutilice o redistribuya estas efemérides, ni cobrar por restringirlas. Es defendible publicar `/v1/efemerides` como un conjunto abierto CC BY-SA 4.0 (el valor que se cobra sería el servicio, no los datos), pero requiere una decisión expresa y una excepción en los términos comerciales. Hasta entonces el servicio **sigue `en_pruebas`** y las fuentes `pendiente`; la decisión del propietario de usarla tal cual está arriba.

Alternativas si no se acepta compartir igual: efemérides de redacción propia a partir de hechos (los hechos no tienen copyright, el texto sí) o un catálogo con licencia permisiva.

## Qué recopila

- Un día de calendario por lectura (español + inglés = 2 peticiones). Cada pasada del cron (120 min) baja como mucho un día, empezando por hoy en Cuba; una lectura vigente (20 h) no se repite, así que el día de hoy y los dos siguientes quedan cubiertos en unas pocas pasadas.
- Verificación: solo se publica un acontecimiento con año pasado, texto, página de es.wikipedia.org y la misma entidad de Wikidata y año en el feed inglés. Mínimo 3 verificados por día; máximo 12. Si no se alcanza, no se publica (se conserva lo anterior y queda una incidencia).
- Orden: puntúan Cuba/La Habana (+4) y música, béisbol, fútbol (+2); empate por orden de Wikipedia.
- Categoría por palabras clave (deporte, ciencia, cultura; si no, historia).
- Sin lectura condicional: el recolector no envía `ETag`/`If-Modified-Since` (opción `sinValidadores`) para que cada lectura traiga el cuerpo completo; el día de los datos entra en la huella, así que una instantánea sin cambios se reescribe una vez al día y no parece caducada.
- Frescura: vigencia 30 días y límite 400 días. Un día ya recopilado se sirve el año siguiente marcado `desactualizado` hasta que se relea.

## Presupuesto Free (estimado por día, 09-COSTES)

| Recurso | Uso |
|---|---|
| Peticiones salientes | ≈ 6 lecturas (3 días × es/en) + 2 de robots.txt ≈ 8 (tope del proyecto: 150) |
| Escrituras KV | ≈ 3 (una por día de calendario, sin respaldo; tope del proyecto: 250) |
| CPU | Respuesta de ~0,5 MB por lectura y dos lecturas por pasada: **sin medir en workerd**; por eso una sola fecha por pasada |

## Pendiente de verificar contra la fuente real

Forma exacta de `pages[].content_urls`, presencia de `wikibase_item` en todas las páginas, tamaño real de la respuesta y CPU de una pasada. Hasta entonces los datos publicados solo pueden ser de prueba.

## Calendario anual precargado (21/12/2026)

- El colector diario solo cubre hoy y los dos días siguientes. Para el resto del año, `scripts/efemerides/construir-anio.ts` descarga los 366 días una sola vez desde el equipo, con las mismas reglas (contraste con la edición inglesa), y prepara 12 claves mensuales `datos:1:efemerides:mes-MM` (≤ 250 KB), que se cargan con `npm run geo:cargar-kv` (12 escrituras).
- La API usa primero la recopilación diaria vigente y, si falta o venció, el calendario mensual. Vigencia del calendario: 400 días; límite: 800. Hay que repetir la carga una vez al año.
- El 1 de enero y el 31 de diciembre superan los 400 acontecimientos y, el primero, 1 MiB de descarga: el límite por día pasó a 2000 y, si el colector no puede bajar uno de ellos, responde el calendario.
- No se ha medido en staging la CPU de leer una clave mensual.

## Descripción y detalle (21/12/2026)

- `descripcion` cuenta qué pasó; `detalle` (opcional, hasta 480 caracteres) añade las primeras frases del artículo enlazado. Ambos vienen en la misma respuesta de Wikimedia: no cuesta ninguna llamada más.
- Se elige el artículo que cita el año del acontecimiento antes que el de un lugar o un concepto. Si ninguno lo cita, titula el propio acontecimiento y no se añade `detalle` (salvo que la descripción tenga menos de 60 caracteres).
- Los cambios respecto a Wikipedia (recorte, mayúscula inicial y limpieza de signos) se declaran en la página `/fuentes` del portal, que ofrece los textos bajo CC BY-SA 4.0.
- Para rehacer el calendario tras cambiar las reglas: `node scripts/efemerides/construir-anio.ts --rehacer` (unos 12 minutos).
