# Ficha de fuente: apagones (`/v1/apagones`)

Estado: **implementado en local el 21/12/2026; servicio `en_pruebas`, fuente `aprobado` por decisión de Yoenis (19/12/2026). Sin desplegar.** Publicarlo es un paso aparte desde `/admin`.

## Condiciones de la decisión de Yoenis (19/12/2026)

El aviso legal de CiberCuba prohíbe reproducir, extraer o reutilizar sus contenidos sin autorización. Yoenis decidió publicar igualmente, bajo su responsabilidad, mientras espera respuesta a la solicitud de permiso enviada por correo:

1. **Solo gratuito**: este servicio nunca forma parte de planes de pago (hoy no existe ninguno; al definirlos, excluir `apagones`).
2. **Crédito y enlace en cada respuesta**: `metadatos.fuentes` lleva «CiberCuba» y `https://www.cibercuba.com/apagones/`, y `metadatos.advertencias` lo repite. Lo comprueba `aplicaciones/api/pruebas/apagones.test.ts`.
3. **Retirable al instante**: pausar el servicio en `/admin` (ciclo `pausado`) responde 503 `SERVICIO_SUSPENDIDO` en la siguiente petición; pausar o rechazar la fuente `cibercuba-apagones` detiene toda lectura (el ejecutor solo lee fuentes `aprobado`). Ambas cosas tienen prueba. Si CiberCuba lo pide: pausar el servicio, rechazar la fuente y borrar la clave KV `datos:1:apagones:nacional`.

## Qué se lee y qué se extrae

- **Una sola página**: la portada `https://www.cibercuba.com/apagones/` (≈ 360 KB, casi toda CSS y un mapa SVG). Una lectura cada 8 h como máximo (cron `2,32 * * * *`, un colector por disparo), lectura condicional con `ETag`/`If-None-Match`, User-Agent identificable (`ManinHoodApiHub/0.2 …`) y comprobación de `robots.txt` una vez al día (no bloquea `/apagones`; si lo hiciera o el sitio devolviera 403, el colector se detiene y no se esquiva).
- **Solo hechos**: cifras en MW, fechas, estados y lugares. **Nunca** el resumen editorial, los titulares, las imágenes ni el texto de las noticias. El HTML es lineal y con topes (800 KB; se recortan con `indexOf` los tres tramos útiles y solo esos pasan por el analizador). Todo lo que no se confirma queda `null`; una fecha que no coincide con la del parte invalida la cifra.
- Mismo origen y estructura que usa Chismecitos (referencia de solo lectura); sus selectores sirvieron de guía, no se copió código ni se usó como fuente.

### Campos que la página realmente ofrece (verificado con una lectura real del 21/12/2026)

| Bloque | Contenido | Observaciones |
|---|---|---|
| `parte` | `fecha`, `disponibilidadMw`, `demandaMw`, `deficitMw`, `afectacionPrevistaMw` (previsión para el pico); `ultimaMedicion` (hora, disponibilidad y demanda); `cierreAnterior` (fecha y afectación máxima registrada) | El parte oficial de la UNE ya no se publica a diario: ese día el último era del 19/12. La fecha del parte viaja siempre en la respuesta. |
| `red` | `estado`: `interconectado`, `caida_total`, `recuperacion` o `null` | Solo se afirma si el atributo de la página es único y coherente con el rótulo «SEN interconectado». |
| `centrales` | Unidades de termoeléctricas con avería, mantenimiento o desconectadas (central, unidad, estado) | «Sin reporte individual reciente» no se publica. |
| `incidencias` | Hasta 10: momento (hora de Cuba con desplazamiento), tipo, lugar (circuito/municipios), causa comunicada si existe y entidad que lo informó | Sin titular redactado por el medio. |

**La página no ofrece horarios por provincia ni por bloque** (el parte nacional es un solo número y las incidencias son por circuito/municipio, sin campo de provincia). Por eso no hay filtro `provincia`; no se infiere de los nombres de lugar.

Filtros: `fecha` (AAAA-MM-DD, hora de Cuba: incidencias de ese día y el parte si es de ese día; la red y las centrales son el estado más reciente) y `campos` (`parte`, `red`, `centrales`, `incidencias`). Cuesta 1 unidad. La respuesta sale de la instantánea KV `datos:1:apagones:nacional`; ninguna petición pública toca CiberCuba.

Frescura: vigente 12 h, `desactualizado` hasta 36 h, después `503 DATOS_NO_DISPONIBLES`. La hora de actualización es la que declara la propia portada («Actualizado … a las HH:MM · Hora de Cuba»); una portada de más de 36 h o con hora futura se rechaza y se conserva el último valor bueno.

## Registro

- Migración `0024_apagones_cibercuba.sql`: ficha `apagones` (`en_pruebas`), fuente `cibercuba-apagones` (`aprobado`, nota «Aprobada por Yoenis el 19/12/2026 mientras CiberCuba responde la solicitud de permiso; retirar al momento si lo piden») y evento de auditoría con actor `migracion`.
- Fixture: `pruebas/fixtures/apagones/portada-cibercuba-2026-12-21.html`, recorte de la portada con solo la estructura y los hechos que lee el colector (sin prosa ni imágenes). Las pruebas usan solo esta fixture.

## Rendimiento (pendiente de medir en staging)

Analizar la portada real tarda ≈ 2–3 ms en caliente y ≈ 10 ms la primera vez en el emulador local (workerd). El límite del plan Free es 10 ms de CPU por invocación: si en staging el colector se queda corto, se parte en dos invocaciones o se recorta más antes de analizar. No se ha desplegado ni medido en Cloudflare.

## Pendiente

- Respuesta de CiberCuba a la solicitud de permiso (si es negativa, retirar según arriba).
- Medir CPU en staging y publicar el servicio desde `/admin` cuando Yoenis lo decida.
- Orígenes alternativos oficiales de la UNE: ninguno estable (su web dejó de publicar partes el 03-10-2026).
