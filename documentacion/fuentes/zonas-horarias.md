# Fuente: zonas horarias y ciudades (`/v1/hora`)

Servicio de cálculo local: no hay proveedor ni tarea de recopilación. La hora se calcula con `Intl` y la base IANA del entorno de ejecución (Workers). Los datos auxiliares viajan **compilados con la API** en `aplicaciones/api/src/servicios/datos/zonas-hora.json` (≈ 112 KB).

## Origen de los datos auxiliares

| Contenido | Fuente | Licencia |
| --- | --- | --- |
| 419 zonas con su país | IANA `zone.tab` (https://data.iana.org/time-zones/tzdb/zone.tab) | Dominio público |
| Nombre en español de la zona (ciudad de referencia) | Unicode CLDR `es`, `exemplarCity` (cuando falta se usa el nombre IANA) | Unicode v3 |
| Nombre en español del país | Unicode CLDR `es`, territorios | Unicode v3 |
| 2 593 ciudades (las 2 500 más pobladas y todas las capitales) con su zona IANA | GeoNames `cities15000.zip` | CC BY 4.0 |
| Alias de ciudades en español (La Habana, Nueva York, Londres…) | Lista propia de ≈ 30 nombres | Propia |

Regenerar: descargar los ficheros a `.cache-datos/geo/` y ejecutar `node scripts/geo/construir-zonas.ts`.

## Reglas del servicio

- `zonas`: hasta 50 zonas IANA válidas para `Intl` (se rechaza lo desconocido con `422 ZONA_NO_ADMITIDA`; se aceptan también alias IANA antiguos como `Asia/Calcutta`).
- `pais` (ISO 3166-1 alfa-2): todas las zonas del país. `ciudad`: coincidencia exacta y, si no la hay, por prefijo (≥ 3 letras), sin distinguir mayúsculas ni acentos; hasta 5 zonas, las de la ciudad más poblada primero. Con `pais` solo busca en ese país. Un nombre que no existe → `422`.
- Se combinan sin repetir y se cortan en 50 con una advertencia en `metadatos`.
- `/v1/hora/zonas` (`pais`, `q`, `cantidad`, `pagina`) lista el catálogo; comparte clave, cuota y ciclo de vida con `/v1/hora` y cuesta una unidad.
- Atribución: cuando una respuesta usa la tabla de ciudades, `metadatos.fuentes` incluye a GeoNames.

## Límites conocidos

- La zona de una ciudad es la que da GeoNames; ciudades pequeñas (< 15 000 hab.) no están y se pide por zona.
- `America/Havana` es UTC−4 en workerd (confirmado por Yoenis, 18/12/2026).
