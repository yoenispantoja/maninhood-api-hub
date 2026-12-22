# Ficha de fuente: efemérides (`/v1/efemerides`)

| Campo | Valor |
|---|---|
| Fuente principal | Wikipedia en español, Feed API «onthisday» de Wikimedia (`selected` a diario; `all` en la carga anual) |
| URL | `https://api.wikimedia.org/feed/v1/wikipedia/es/onthisday/{selected\|all}/MM/DD` |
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

## Listas (`tipo`, contrato 0.9.0, 22/12/2026)

| `tipo` | Contenido | Origen |
|---|---|---|
| `destacadas` (por defecto) | La selección de la portada de Wikipedia, en su orden (máx. 10) | feed `selected` |
| `acontecimientos` | Máx. 10, con Cuba y la afinidad primero | feed `events`, contrastado en inglés |
| `nacimientos`, `fallecimientos` | Máx. 10 por día | feeds `births` y `deaths` |
| `cuba` | Hechos de Cuba | `datos/efemerides/cuba.json` y Wikipedia (2021 en adelante) |

Cada elemento es una línea (`descripcion`) sin el año: «Nace Joe Cocker, músico británico.» `titulo` es la persona o entidad principal y `enlace` su artículo. `detalle` desaparece del contrato.

**Regla de las personas**: el día puede traer 145 nacimientos; se publican 10: primero las cubanas (el texto menciona cubano/cubana, Cuba o La Habana), después las confirmadas en la edición inglesa (mismo año y entidad de Wikidata) y, dentro de cada grupo, las más recientes. Limitación conocida: «confirmada y reciente» no equivale a «famosa».

**Contraste en inglés**: las destacadas no se contrastan (las eligen los editores de la portada). Los acontecimientos sí (se exige), y en las personas el contraste solo ordena.

## Qué recopila

- **Colector diario**: solo `destacadas`, una llamada (`.../es/onthisday/selected/MM/DD`, ~90 KB) por día de calendario: hoy en Cuba y los dos siguientes, ≈ 3 llamadas al día (antes 6). Mínimo 3 elementos; si no, se conserva lo anterior y queda una incidencia.
- **Por qué no `all` a diario**: medido el 22/12, `all` en español pesa 1,2 MB (3,1 MB el 1 de enero) y el contraste en inglés suma otros ~2 MB: no caben en la CPU del plan Free. El resto de listas cambia poco y sale del calendario anual.
- Sin lectura condicional: la opción `sinValidadores` trae siempre el cuerpo completo.
- Frescura: vigencia 30 días y límite 400 días.

## Calendario anual

- `scripts/efemerides/construir-anio.ts` descarga los 366 días una vez desde el equipo (`all` en español y en inglés, 732 llamadas) y prepara 12 claves mensuales `datos:1:efemerides:mes-MM`, que se cargan con `npm run geo:cargar-kv` (12 escrituras). Vigencia 400 días, límite 800: repetir una vez al año. `--rehacer` descarta lo descargado.
- La API usa la clave diaria solo para `destacadas`; el resto lee el calendario mensual y solo valida el día pedido.
- Carga del 22/12/2026: 366 días, 732 llamadas (puntuales, fuera del tope diario), ~13 min. Mayor clave mensual 281 KB (objetivo ≤ 300 KB; con 15 personas llegaba a 361 KB). Elementos: 1789 destacadas, 3562 acontecimientos, 3640 nacimientos, 3640 fallecimientos, 838 de Cuba (3 añadidos desde Wikipedia).
- Huecos de la fuente: 8 días sin selección de portada usan 5 acontecimientos verificados como destacadas; 2 días (entre ellos el 1 de enero) no traen nacimientos ni fallecimientos y esas listas salen vacías.
- La CPU de leer una clave mensual no se ha medido en staging.
- **Orden de despliegue**: cargar las 12 claves mensuales junto con la API nueva; las claves con el formato anterior (sin `tipo`) no son válidas. Aplicar la migración `0053` (filtro `tipo` y URL `selected`).

## Efemérides de Cuba (base propia)

- Origen: volcado MySQL de Yoenis de 2021 (1697 filas). **Licencia sin confirmar**: los cuerpos parecen copiados de otros sitios y **no se publican**; solo la línea redactada a partir del título (un hecho).
- Criterio de «hecho de Cuba»: el título nombra a Cuba, un lugar o una figura cubana; o el comienzo del texto menciona a Cuba; o el texto la menciona dos veces. Se descartaron a mano las filas ajenas, los títulos vagos y las fechas contradictorias (835 conservadas).
- `enlace` solo si es un nacimiento o fallecimiento que Wikipedia publica ese día, con el mismo año y persona.
- Los hechos de 2021 en adelante salen solo de las listas `selected` y `events` de Wikipedia que mencionan a Cuba; nada se inventa. La mención debe verse en la línea publicada.
- Las fechas del volcado no se han verificado una a una.
