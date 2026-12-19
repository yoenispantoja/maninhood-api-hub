# Fuente: países (`/v1/paises`)

Servicio de catálogo estático: no hay proveedor ni tarea de recopilación y ninguna petición consulta a terceros. Los datos viajan **compilados con la API** en `aplicaciones/api/src/servicios/datos/paises.json` (≈ 77 KB, 250 países y territorios).

## Origen de los datos

| Contenido | Fuente | Licencia |
| --- | --- | --- |
| Códigos ISO alfa-2/alfa-3, capital, continente, población, superficie, moneda (ISO 4217), idiomas, prefijo telefónico y dominio | GeoNames `countryInfo.txt` (https://download.geonames.org/export/dump/) | CC BY 4.0 |
| Nombre del país y de los idiomas en español | Unicode CLDR `es` (`cldr-localenames-full`) | Licencia Unicode v3 |
| Capital en español | Lista propia de nombres (≈ 140 capitales que difieren de la forma inglesa o sin acentos de GeoNames) | Propia |
| Zonas horarias IANA de cada país | `zonas-hora.json` (IANA `zone.tab`, ver `zonas-horarias.md`) | Dominio público |
| Bandera | Calculada en ejecución a partir del código ISO (emoji de indicadores regionales) | — |

## Verificación de licencias (19/12/2026)

- GeoNames: el `readme.txt` de los volcados declara «Creative Commons Attribution 4.0» (https://download.geonames.org/export/dump/readme.txt) y la página https://www.geonames.org/export/ confirma el uso comercial con atribución. Datos «tal cual», sin garantía. **Limpia**: la atribución viaja en `metadatos.fuentes` de cada respuesta.
- CLDR: Licencia Unicode v3, ya registrada para `/v1/hora`.
- Descartado: `mledoze/countries` (ODbL: obligaciones de compartir igual sobre bases derivadas).

## Reglas del servicio

- `codigo` (CSV, ISO alfa-2, hasta 50), `continente` (AF, AN, AS, EU, NA, OC, SA), `q` (nombre en español, sin acentos ni mayúsculas), `campos`, `cantidad` (1–50) y `pagina` (1–10). Orden estable por código.
- Un código desconocido no falla: se omite y se avisa en `metadatos.advertencias`.
- Cuesta 1 unidad de cuota; se valida, limita y cuenta antes de leer los datos, como el resto.
- Se excluyen CS y AN (territorios disueltos). `capital` o `moneda` pueden ir vacías en territorios sin ellas (Antártida, Isla Bouvet…).

## Límites conocidos

- Población y superficie son las de GeoNames en el momento de compilar; no se actualizan sin regenerar.
- GeoNames asigna a Cuba los idiomas `es` y `pap`; se respeta su dato. Los nombres de capital que no están en la lista propia salen como los da GeoNames.
- Regenerar: descargar `countryInfo.txt` a `.cache-datos/geo/` y ejecutar `node scripts/geo/construir-paises.ts` (después de `construir-zonas.ts`).
