# Béisbol cubano (`/v1/beisbol-cubano`)

Posiciones y estadísticas de la Serie Nacional de Béisbol de Cuba. Estado: `en_pruebas`; la fuente `zonadestrike-beisbol` está `pendiente` (solo Yoenis la aprueba) y, mientras lo esté, la ingesta rechaza los envíos con 409.

## Origen y términos

- **Origen real: el sitio web de la Federación Cubana de Béisbol (beisbolcubano.cu)**, que ZonaDeStrike extrae («scraping», con Playwright) en su flujo de GitHub Actions `Update current season` (a las 20:00 y a las 00:00 de La Habana). ZonaDeStrike no es el titular de los datos.
- **Los términos de uso de la federación NO se han revisado** y no consta permiso de redistribución. Antes de aprobar la fuente hay que (1) revisar los términos de beisbolcubano.cu y (2) confirmar con ZonaDeStrike que su extracción puede reutilizarse. Hasta entonces el servicio no sale del estado `en_pruebas` (404 en público).
- Solo se publican hechos: nombre, equipo, posición y estadísticas. Nunca fotos, números de camiseta ni datos personales (el script de envío los descarta antes de salir de GitHub).
- Esta API **no consulta** ni a ZonaDeStrike ni a la federación ni a Hostinger. ZonaDeStrike EMPUJA los datos; cada petición pública solo lee KV.

## Contrato

| Ruta | Qué devuelve | Lee de KV |
|---|---|---|
| `GET /v1/beisbol-cubano` | Posiciones por grupo (`grupo`, `equipo`): `jg`, `jp`, `jj`, `pro`, `ultimos10`, `racha`, `dif` | `posiciones` |
| `GET /v1/beisbol-cubano/lideres` | Líderes (`categoria` bateo/pitcheo/fildeo, `estadistica`, `equipo`, `calificados`, `cantidad` ≤ 25), con empates (1, 1, 3) | grupo (+ `posiciones` para los mínimos de las tasas) |
| `GET /v1/beisbol-cubano/jugadores` | Estadísticas por jugador (`grupo`, `equipo`, `posicion`, `q`, `orden`, `sentido`, `cantidad` ≤ 50, `pagina` ≤ 10, `campos`) | grupo |

Cada petición cuesta 1 unidad y lee 1 o 2 claves de KV. Las claves: `datos:1:beisbol-cubano:{posiciones|bateo|pitcheo|fildeo}` (1,9 KB, 73 KB, 62 KB y 107 KB con la muestra real de octubre). El glosario de estadísticas (clave del contrato ↔ columna de la fuente) vive en `paquetes/contratos/src/servicios/beisbol-cubano.ts` (`columnasEstadisticas`) y en el OpenAPI.

Reglas:

- Un dato que la fuente no publica («-») es `null`, nunca 0.
- **`outs`** (columna `INN` de la fuente) son entradas × 3 (3.2 entradas = 11 outs), como en ZonaDeStrike.
- El orden de las posiciones es el de la fuente; `dif` es texto («-» = el líder).
- Mínimos de las tasas (promedios, WHIP…) en los líderes, **inferidos** (la federación no los documenta; ZonaDeStrike los infirió de sus umbrales publicados): bateo ≥ 2,7 CB por juego del equipo que menos ha jugado; pitcheo ≥ 1 entrada (3 outs) por juego; fildeo ≥ 6 entradas (18 outs) por juego y 1 entrada por juego los lanzadores. Sin tabla de posiciones se usan valores fijos de respaldo y se avisa. Los conteos no exigen mínimo. `calificados=false` los lista todos con `calificado: false`.
- El equipo y la posición salen del roster oficial por coincidencia única del nombre completo normalizado (el mismo criterio de ZonaDeStrike; 100 % de coincidencias en la muestra). Sin coincidencia: `equipo` y `posicion` null, nunca adivinados.
- Datos antiguos: se sirven la última versión válida con su fecha **real** y `desactualizado: true`; pasados 14 días del último envío dejan de servirse (503).

## Ingesta (`POST /ingesta/beisbol-cubano/{parte}`)

Partes: `posiciones`, `bateo`, `pitcheo`, `fildeo`. Cuerpo `{ version: 1, generadoEn, datos }` (esquema estricto `esquemaIngestaBeisbol`), máximo 256 KB.

- **Autenticación:** HMAC-SHA256 con el secreto `SECRETO_INGESTA_ZONADESTRIKE` (propio de este socio, distinto del de `/admin`), igual que el esquema de ZonaDeStrike: cabeceras `X-Ingesta-Fecha` (segundos Unix; ±5 min), `X-Ingesta-Nonce` (32 hex, un solo uso) y `X-Ingesta-Firma` = HMAC de `fecha \n nonce \n parte \n cuerpo`. El nonce se guarda en D1 (`ingesta_nonces`, migración 0051), no en KV.
- Orden de comprobaciones: secreto configurado → cabeceras y fecha → tamaño → firma → nonce → JSON → esquema → fuente aprobada → antigüedad (≤ 48 h, no futuro) → idempotencia (mismo contenido: sin escritura hasta 3/4 de la vigencia; uno anterior no retrocede, 409) → presupuesto → escritura.
- **Presupuesto KV:** 4 partes × 2 envíos al día = **8 escrituras/día**, tope de la ingesta **24/día** (el proyecto tiene 250; el contenido idéntico no escribe). Sin llamadas externas.
- Revocar: cambiar el secreto o rechazar/pausar la fuente en /admin (esto además borra las cuatro instantáneas).
- Activar en staging (hace falta decisión de Yoenis): `wrangler secret put SECRETO_INGESTA_ZONADESTRIKE --env staging` (≥ 64 caracteres aleatorios) y aprobar la fuente `zonadestrike-beisbol` en /admin.

## Qué pegar en el repositorio de ZonaDeStrike (no se toca desde aquí)

1. Copiar **tal cual** `documentacion/fuentes/beisbol-cubano/publicar-en-el-hub.mjs` a `scripts/publish-hub.mjs`. No tiene dependencias: lee `data/season-runs/latest.json` y `standings-latest.json` (los que su flujo ya produce), los reduce y envía las partes firmadas con reintentos. Con una extracción incompleta no envía nada (mismas comprobaciones que `publish-season.mjs`).
2. Añadir los secretos del entorno `production` de GitHub: `HUB_URL` (https, sin barra final) y `HUB_SECRETO_INGESTA` (el mismo valor que el secreto del Worker).
3. Añadir este paso a `.github/workflows/season-refresh.yml`, **después** de «Publish standings to Hostinger» y antes de la subida del artefacto:

```yaml
      - name: Publish snapshot to ManinHood API Hub
        # Un fallo del hub nunca debe romper la publicación propia de ZonaDeStrike.
        continue-on-error: true
        env:
          HUB_URL: ${{ secrets.HUB_URL }}
          HUB_SECRETO_INGESTA: ${{ secrets.HUB_SECRETO_INGESTA }}
        run: node scripts/publish-hub.mjs
```

El script solo lee archivos locales del job y llama a la URL del hub: no añade ninguna petición a Hostinger ni a la federación (su extracción sigue siendo una sola por ejecución). El paso no hace falta que sea condicional: sin secretos el script falla con un mensaje claro y `continue-on-error` lo absorbe.

## Carga local de la muestra (solo local)

`npm run beisbol:cargar-local` (en `aplicaciones/api`) lee **en solo lectura** `D:\xampp2\htdocs\zonadestrike\zonadestrike_stats\data\season-runs` (otra carpeta como argumento), construye las cuatro instantáneas con el mismo script de arriba y las escribe en el KV **local** (`wrangler kv key put --local`). Conservan su fecha real y salen `desactualizado: true`; en local solo se alarga el límite de servicio. Con la muestra del repositorio: extracción de temporada del **19/10/2026** (la carpeta de ejecuciones más reciente, 23/10, solo contiene HTML sin su `latest.json`) y posiciones del 20/10/2026. Muestra: 16 equipos, 273 bateadores, 221 lanzadores y 476 filas de fildeo; 0 jugadores sin equipo ni posición.

## Qué falta o no se ha verificado

- Términos de la federación y permiso de ZonaDeStrike (bloquea la aprobación de la fuente).
- La ingesta no se ha probado contra el flujo real de GitHub: se probó con firmas generadas por el mismo script y con envíos sintéticos. Falta una ejecución real en staging tras aprobar la fuente y fijar el secreto.
- CPU de `/jugadores?grupo=fildeo` (107 KB de JSON validado en cada petición) **no medida en workerd de producción**; si se acerca a los 10 ms habrá que partir el grupo por equipo.
- Los nombres de equipo son los usuales (Industriales, Granma…); los códigos son los de la fuente.
