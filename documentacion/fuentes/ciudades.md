# Fuente: ciudades (`/v1/ciudades`)

Servicio de catálogo estático: sin proveedor, recopilación ni consultas externas. Los datos viven en **KV** (`datos:1:ciudades:{ISO2}`, una clave por país, y `datos:1:ciudades:indice-100k`), no en el bundle del Worker. `scripts/geo/construir-ciudades.ts` los prepara en `.cache-datos/kv/ciudades.json` y `npm run geo:cargar-kv` (en `aplicaciones/api`) los carga en el KV local; con `-- --staging` los cargaría en el remoto, solo con autorización. La carga omite las claves cuyo contenido no cambió (huellas SHA-256 en `datos:1:geo:huellas`): ≈ 245 escrituras la primera vez, 0 después, bajo el límite Free de 1 000 al día.

## Origen de los datos

| Contenido | Fuente | Licencia |
| --- | --- | --- |
| 34 298 ciudades de 15 000 habitantes o más en 244 países: id, nombre, nombre ASCII, coordenadas, población, zona horaria IANA, capital (`PPLC`) | GeoNames `cities15000.zip` (https://download.geonames.org/export/dump/) | CC BY 4.0 |
| Nombre de la región (admin1) | GeoNames `admin1CodesASCII.txt` | CC BY 4.0 |

Licencia verificada el 19/12/2026 en el `readme.txt` de los volcados y en https://www.geonames.org/export/ (uso comercial con atribución; datos «tal cual»). La atribución viaja en `metadatos.fuentes`.

## Reglas del servicio

- `pais` (ISO alfa-2) es obligatorio salvo que se indique `q` (≥ 3 letras). `q` es un prefijo del nombre o del nombre ASCII, sin acentos ni mayúsculas. `region` coincide exactamente (sin acentos) con el campo `region`. `poblacionMinima`, `campos`, `cantidad` (1–50) y `pagina` (1–10). Orden: población descendente.
- Sin `pais`, `q` solo lee la clave `indice-100k` (ciudades de ≥ 100 000 habitantes, 6 296) para no analizar todo el catálogo en una petición; se avisa en `metadatos.advertencias`.
- Con `pais` solo se lee y analiza la clave de ese país, después de validar y contar la cuota. Un país sin clave (p. ej. AQ) devuelve lista vacía con advertencia.
- 1 unidad de cuota; se valida, limita y cuenta antes de leer los datos.

## Tamaño

Primera versión (JSON dentro del bundle): gzip 1 222 KiB. Se descartó por coste de arranque en cada aislado y por no dejar margen al límite Free de 3 MiB. Con KV, el bundle de la API vuelve a 770 KiB (gzip 181 KiB). Se guardan 34 298 ciudades en 3,7 MB repartidos en 245 claves (la mayor, China, ≈ 150 KB).

## Límites conocidos

- Nombres y regiones tal como los da GeoNames (inglés o idioma local: «Havana», «Castille and León»); no se traducen al español, a diferencia de `/v1/hora?ciudad=`.
- Ciudades de menos de 15 000 habitantes no están.
- Pruebas: usan ciudades reales recortadas de GeoNames en `pruebas/fixtures/ciudades/` (CU, ES, US e índice), sembradas en el KV de pruebas.
- Regenerar: descargar `cities15000.zip` y `admin1CodesASCII.txt` a `.cache-datos/geo/` y ejecutar `node scripts/geo/construir-ciudades.ts`.
