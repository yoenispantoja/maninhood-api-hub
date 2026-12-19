# Fuente: códigos postales (`/v1/codigos-postales`)

Servicio de catálogo en KV: sin proveedor, recopilación ni consultas externas. Países iniciales: **ES, US, MX, UY, AR, CO**.

## Origen y licencia

| Contenido | Fuente | Licencia |
| --- | --- | --- |
| Código, lugar, región (admin1), subregión (admin2) y coordenadas | GeoNames, ficheros por país de https://download.geonames.org/export/zip/ (`ES.zip`, `US.zip`…) | CC BY 4.0 |

Licencia verificada el 19/12/2026 en https://download.geonames.org/export/zip/readme.txt: «Creative Commons Attribution 4.0», con crédito a GeoNames (basta un enlace a geonames.org); datos «tal cual». La atribución viaja en `metadatos.fuentes`.

Excepciones que recoge ese readme (por eso solo se cargan países sin ellas, salvo la nota de Argentina):
- Reino Unido: datos con copyright y derechos de base de datos de Royal Mail; **no incluido**.
- Chile, China, Irlanda, Malta, Canadá, Países Bajos y Brasil: solo códigos parciales «por razones de copyright» o ficheros completos aparte; **no incluidos**.
- Argentina: GeoNames publica solo las 5 primeras posiciones del código; **incluida** con esa limitación (el código CPA completo no está).

## Reparto en KV

`scripts/geo/construir-codigos-postales.ts` prepara `.cache-datos/kv/codigos-postales.json` y `npm run geo:cargar-kv` (en `aplicaciones/api`) lo carga: una clave por país y prefijo de 2 caracteres, `datos:1:codigos-postales:{ISO2}:{PREFIJO}` (380 claves, 249 902 códigos; la mayor, MX:33, ≈ 417 KB). La carga omite claves sin cambios (huellas SHA-256). La variante `-- --staging` es remota y requiere autorización de Yoenis. La primera carga (≈ 380 escrituras, más 245 de ciudades) queda por debajo de las 1 000 escrituras diarias del plan Free si se reparte en días distintos o se hacen ambas el mismo día.

## Reglas del servicio

- `pais` (obligatorio, solo los cargados; otro → 400) y `codigo` (obligatorio, ≥ 2 caracteres alfanuméricos, es un **prefijo**). `q` (≥ 2 letras) filtra por nombre del lugar, sin acentos ni mayúsculas, dentro de los códigos que empiezan por `codigo`. `campos`, `cantidad` (1–50), `pagina` (1–10). Orden: código y lugar.
- La petición solo lee la partición `{pais}:{2 primeros caracteres}`, después de validar y contar la cuota (1 unidad). Una partición sin datos devuelve lista vacía.
- `q` sin `codigo` no existe: obligaría a leer todas las particiones del país.

## Límites conocidos

- Nombres de lugar y regiones como los da GeoNames (sin acentos en algunos países: «Almeria»).
- Un código puede repetirse con varios lugares (localidades que lo comparten).
- Pruebas: usan particiones reales recortadas en `pruebas/fixtures/codigos-postales/`.
