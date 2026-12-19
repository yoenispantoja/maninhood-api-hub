# Fuente: ciudades (`/v1/ciudades`)

Servicio de catálogo estático: sin proveedor, recopilación ni consultas externas. Los datos viajan **compilados con la API** en `aplicaciones/api/src/servicios/datos/ciudades/` (un JSON por país, más `indice.json` y `cargadores.ts`, generados por `scripts/geo/construir-ciudades.ts`).

## Origen de los datos

| Contenido | Fuente | Licencia |
| --- | --- | --- |
| 34 298 ciudades de 15 000 habitantes o más en 244 países: id, nombre, nombre ASCII, coordenadas, población, zona horaria IANA, capital (`PPLC`) | GeoNames `cities15000.zip` (https://download.geonames.org/export/dump/) | CC BY 4.0 |
| Nombre de la región (admin1) | GeoNames `admin1CodesASCII.txt` | CC BY 4.0 |

Licencia verificada el 19/12/2026 en el `readme.txt` de los volcados y en https://www.geonames.org/export/ (uso comercial con atribución; datos «tal cual»). La atribución viaja en `metadatos.fuentes`.

## Reglas del servicio

- `pais` (ISO alfa-2) es obligatorio salvo que se indique `q` (≥ 3 letras). `q` es un prefijo del nombre o del nombre ASCII, sin acentos ni mayúsculas. `region` coincide exactamente (sin acentos) con el campo `region`. `poblacionMinima`, `campos`, `cantidad` (1–50) y `pagina` (1–10). Orden: población descendente.
- Sin `pais`, `q` solo recorre `indice.json` (ciudades de ≥ 100 000 habitantes, 6 296) para no analizar todo el catálogo en una petición; se avisa en `metadatos.advertencias`.
- Con `pais` solo se analiza el JSON de ese país (una vez por aislado del Worker). Un país sin ciudades (p. ej. AQ) devuelve lista vacía con advertencia.
- 1 unidad de cuota; se valida, limita y cuenta antes de leer los datos.

## Tamaño

Bundle del Worker de la API (`wrangler deploy --dry-run`): 760 KiB (gzip 180 KiB) antes → 4 092 KiB (gzip 1 222 KiB) después. El límite del plan Free es 3 MiB comprimido. Todos los JSON van dentro del bundle (los cargadores son perezosos solo en tiempo de análisis, no de empaquetado). Reducciones aplicadas: nombre ASCII omitido si coincide con el nombre y coordenadas a 4 decimales (≈ 11 m).

## Límites conocidos

- Nombres y regiones tal como los da GeoNames (inglés o idioma local: «Havana», «Castille and León»); no se traducen al español, a diferencia de `/v1/hora?ciudad=`.
- Ciudades de menos de 15 000 habitantes no están.
- Regenerar: descargar `cities15000.zip` y `admin1CodesASCII.txt` a `.cache-datos/geo/` y ejecutar `node scripts/geo/construir-ciudades.ts`.
