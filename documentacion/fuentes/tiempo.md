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

## Catálogo cerrado

`la-habana-cu` (23,1136; −82,3666), `madrid-es`, `miami-us`, `montevideo-uy`. Una ciudad nueva es una decisión de catálogo (contrato `tiempo.ts`), no un parámetro libre.

## Validaciones del recolector (de Chismecitos)

Unidades `celsius` y `mm`; `updated_at` del modelo ≤ 24 h y no futuro (+5 min); coordenadas a ±0,02°; 24 puntos horarios completos con temperatura −80…65 °C, lluvia 0…1000 mm y símbolo `[a-z_]+`; mínima = floor, máxima = ceil, lluvia = suma redondeada a 0,1. Descripción en español por precedencia de símbolos: tormenta > aguanieve > nieve > lluvia > el más frecuente (despejado, poco nuboso, parcialmente nuboso, nuboso, niebla); un símbolo desconocido rechaza la ciudad. La segunda ventana (24–48 h) es opcional: si MET no trae las 24 horas, solo se publica la primera.

## Filtros

`ciudadId`, `dias` (1–2), `unidades` (`metricas` | `imperiales`, conversión local). `campos=horas` añade los 24 puntos.

## Frescura y último valor bueno

El estado por ciudad se mide desde la actualización del modelo: `fresco` ≤ 6 h, `desactualizado` ≤ 24 h, `no_disponible` después. Una ciudad que falla conserva su pronóstico anterior (aviso en el resumen del recolector); si fallan todas, la ejecución queda en error con incidencia y KV no se toca.

## Presupuesto Free (estimado por día)

Cron `2,32 * * * *`, un colector por disparo; el tiempo se intenta cada 180 min (8 veces).

| Recurso | Uso |
|---|---|
| Peticiones salientes | 4 por intento (+1 de robots.txt al día) ≈ 33. Con Expires/304 menos |
| Escrituras KV | ≤ 8 (sin copia de respaldo, `respaldo: false`) y solo si cambió |
| Consultas D1 | ≈ 12 por intento (fuentes, ejecuciones, estado condicional) |
| CPU | 4 ciudades (JSON de ~19 KB cada una): ≈ 0,7 ms medidos en Node |
