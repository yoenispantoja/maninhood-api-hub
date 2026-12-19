# Licencias de datos y componentes de terceros

Datos abiertos incluidos en el repositorio ya transformados. Se descargan una sola vez con scripts de `scripts/geo/` a `.cache-datos/` (no versionado); **ninguna petición pública los consulta en origen**.

| Dato | Fuente | Licencia | Obligación | Uso en el Hub |
| --- | --- | --- | --- | --- |
| Zonas horarias y país de cada zona (`zone.tab`) | IANA tz database, https://www.iana.org/time-zones | Dominio público | Ninguna | `/v1/hora`, `/v1/hora/zonas` |
| Nombres de ciudades de referencia de las zonas en español | Unicode CLDR (`cldr-dates-full`, `cldr-localenames-full`), https://github.com/unicode-org/cldr-json | Licencia Unicode v3 (uso comercial, copia y modificación libres) | Conservar el aviso de copyright y permiso con las copias | `/v1/hora/zonas` |
| Ciudades más pobladas y capitales (`cities15000`) | GeoNames, https://www.geonames.org/ | CC BY 4.0 | Citar a GeoNames y enlazar la licencia; cada respuesta lo declara en `metadatos.fuentes` | `ciudad=` de `/v1/hora` |
| Datos de países (códigos, capital, población, superficie, moneda, idiomas, prefijo, dominio; `countryInfo.txt`) | GeoNames, https://download.geonames.org/export/dump/ | CC BY 4.0 | Citar a GeoNames y enlazar la licencia; cada respuesta lo declara en `metadatos.fuentes` | `/v1/paises` |
| Ciudades de ≥ 15 000 habitantes por país y nombres de regiones (`cities15000`, `admin1CodesASCII`) | GeoNames, https://download.geonames.org/export/dump/ | CC BY 4.0 | Citar a GeoNames y enlazar la licencia; cada respuesta lo declara en `metadatos.fuentes` | `/v1/ciudades` |
| Códigos postales de ES, US, MX, UY, AR y CO (`export/zip/{PAIS}.zip`) | GeoNames, https://download.geonames.org/export/zip/ | CC BY 4.0 (el readme exceptúa Reino Unido, Chile, China, Irlanda, Malta, Canadá, Países Bajos y Brasil, que no se cargan; Argentina solo trae 5 posiciones) | Citar a GeoNames y enlazar la licencia; cada respuesta lo declara en `metadatos.fuentes` | `/v1/codigos-postales` |
| Acontecimientos del día (feed «onthisday» de es.wikipedia.org; cotejo con en.wikipedia.org) | Wikimedia, https://api.wikimedia.org/feed/v1/wikipedia/es/onthisday/ | CC BY-SA 4.0 (texto de Wikipedia) | Atribución con enlace al artículo y a la licencia, indicar cambios y **compartir igual sin restricciones adicionales**. Aprobada por Yoenis el 19/12/2026 tal cual (atribución y enlace a la licencia en cada respuesta); compartir igual a revisar al decidir los planes de pago (ver documentacion/fuentes/efemerides.md) | `/v1/efemerides` (aún sin datos reales) |
| Parte diario del SEN (apagones) | UNE (origen) vía CiberCuba/Cubadebate | Sin licencia de reutilización; el aviso legal de CiberCuba prohíbe extraer o reutilizar | **No se usa.** Ver documentacion/fuentes/apagones.md | Ninguno |
| Tasas oficiales del BCC (`api.bc.gob.cu`) | Banco Central de Cuba | Sin licencia de reutilización; términos: no copiar ni distribuir sin autorización | **Usada bajo riesgo asumido por Yoenis (19/12/2026)**: los términos piden autorización para reproducir; solicitar permiso formal a legal@bc.gob.cu. Atribución «Banco Central de Cuba». Ver documentacion/fuentes/divisas.md | `/v1/divisas?mercado=oficial-cuba` |
| Tasa informal CUP (elTOQUE, Periódico Cubano, CiberCuba) | Medios privados | Uso automatizado/extracción prohibido o sin términos legibles | **No se usa.** Ver documentacion/fuentes/divisas.md | Ninguno |

Texto de atribución: «Ciudades: GeoNames (CC BY 4.0). Nombres en español: Unicode CLDR.» Países: «GeoNames (CC BY 4.0). Nombres en español: Unicode CLDR.» Ciudades por país: «Ciudades: GeoNames (CC BY 4.0).» Códigos postales: «Códigos postales: GeoNames (CC BY 4.0).»

Los datos de GeoNames se ofrecen «tal cual», sin garantía de exactitud. Detalles en `documentacion/fuentes/zonas-horarias.md`.
