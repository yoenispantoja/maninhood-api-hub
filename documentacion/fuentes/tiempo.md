# Ficha de fuente: tiempo (`/v1/tiempo`)

| Campo | Valor |
|---|---|
| Fuente | MET Norway · Locationforecast 2.0, variante `compact` |
| URL base | `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=…&lon=…` |
| Términos | https://api.met.no/doc/TermsOfService (por releer antes de aprobar) |
| Licencia | CC BY 4.0: uso comercial permitido con atribución |
| Atribución | «Datos meteorológicos de MET Norway (CC BY 4.0)» (sale en `metadatos.fuentes`) |
| Estado | **pendiente**: aprobar en `/admin` (Fuentes de servicios) tras leer los términos |
| Requisitos de MET | `User-Agent` identificable con contacto (ya lo envía el recolector), respetar `Expires` (≥ 1 h), `If-Modified-Since`, máximo 4 decimales en las coordenadas |

## Catálogo cerrado (22 ciudades, 21/12/2026)

Las 15 capitales provinciales de Cuba (La Habana, Pinar del Río, Artemisa, San José de las Lajas, Matanzas, Cienfuegos, Santa Clara, Sancti Spíritus, Ciego de Ávila, Camagüey, Las Tunas, Holguín, Bayamo, Santiago de Cuba, Guantánamo), Nueva Gerona (Isla de la Juventud) y la diáspora: Miami, Tampa, Madrid, Barcelona, Montevideo y Ciudad de México. Los identificadores son `nombre-en-minúsculas-sin-tildes-cc` (`la-habana-cu`, `ciudad-de-mexico-mx`…). Una ciudad nueva es una decisión de catálogo (contrato `tiempo.ts`) y cuesta llamadas: consulta antes la tabla de presupuesto.

## Validaciones del recolector (de Chismecitos)

Unidades `celsius` y `mm`; `updated_at` del modelo ≤ 24 h y no futuro (+5 min); coordenadas a ±0,02°; 24 puntos horarios completos con temperatura −80…65 °C, lluvia 0…1000 mm y símbolo `[a-z_]+`; mínima = floor, máxima = ceil, lluvia = suma redondeada a 0,1. Descripción en español por precedencia de símbolos: tormenta > aguanieve > nieve > lluvia > el más frecuente (despejado, poco nuboso, parcialmente nuboso, nuboso, niebla); un símbolo desconocido rechaza la ciudad. La segunda ventana (24–48 h) es opcional: si MET no trae las 24 horas, solo se publica la primera.

## Filtros

`ciudadId`, `dias` (1–2), `unidades` (`metricas` | `imperiales`, conversión local). `campos=horas` añade los 24 puntos.

## Frescura y último valor bueno

El estado por ciudad se mide desde la actualización del modelo: `fresco` ≤ 12 h, `desactualizado` ≤ 36 h, `no_disponible` después (con una lectura cada 12 h por ciudad, 6 h dejaría medio día en «desactualizado»). Una ciudad que falla conserva su pronóstico anterior (aviso en el resumen del recolector); si fallan todas, la ejecución queda en error con incidencia y KV no se toca.

## Presupuesto Free (por día)

Cron `2,32 * * * *`, un colector por disparo. El tiempo se despierta cada 60 min y **solo lee las ciudades cuya lectura venció (≥ 12 h, o el `Expires` de MET si es mayor), 8 como máximo por ejecución**, las más atrasadas primero; una ciudad que falla no se reintenta hasta pasadas 3 h. Primera vuelta: 3 ejecuciones (9, 8 y 6 llamadas, robots solo la primera).

| Recurso | Uso |
|---|---|
| Peticiones salientes | 22 ciudades × 2 lecturas = **44** + 1 de robots.txt ≈ **45**. Con 304 sigue contando como llamada |
| Subrequests por ejecución | ≤ 8 lecturas + robots + 2 KV + ≈ 12 D1 ≈ 25 (límite Free: 50) |
| Escrituras KV | ≈ 6 (3 tandas × 2 vueltas), solo si cambió; sin copia de respaldo |
| CPU por ejecución | 8 conversiones ≈ 1,3 ms (Node, orientativo) + validar el snapshot completo (22 ciudades); **no medido en workerd**: vigilar el límite de 10 ms |
| Lectura pública | /v1/tiempo valida el snapshot entero (22 ciudades ≈ 100 KB); si la CPU de la API se acerca al límite habrá que partirlo por provincia |

### Presupuesto de llamadas de todo el proyecto (150/día)

| Servicio | Lecturas | Llamadas/día |
|---|---|---|
| Noticias (4 fuentes aprobadas, cada 120 min) | 4 × 12 | 48 + 4 robots = **52** |
| Tiempo (22 ciudades, 2 al día) | 44 | **45** |
| Divisas BCC (13 monedas, 1 vez al día + robots) | 13 | **14** (hasta 27 si el BCC tarda en publicar) |
| Divisas informal CiberCuba | 2–4 | **5** |
| Apagones (cada 8 h) | 3 | **4** |
| Efemérides (es + en, cada ≈ 12 h) | ≈ 4 | **≈ 6** |
| **Total** | | **≈ 126 (hasta ≈ 139)** de 150 |

Si hay que hacer sitio: noticias a 180 min (−17), tiempo a una lectura al día en las ciudades de la diáspora (−8). Subir el tope de 150 es una decisión del propietario.
