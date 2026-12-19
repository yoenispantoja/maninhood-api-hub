# Motor de servicios

El motor es la maquinaria que **recopila, construye y dispone** la información del Hub. Esta nota resume las decisiones; los contratos viven en `paquetes/contratos/src/motor/` y el código en `aplicaciones/api/src/motor/`, `aplicaciones/api/src/rutas/admin/` y `aplicaciones/recolectores/src/noticias/`.

## Piezas

```
Administración (/admin en el portal)
      │  Bearer SECRETO_ADMIN, CORS solo portal, auditoría
      ▼
API Worker  /admin/v1 ──────► D1: fichas_servicio, fuentes_noticias, reglas_clasificacion,
      │                           ejecuciones_fuente, eventos_auditoria
      │  service binding + X-Secreto-Interno
      ▼
Recolectores Worker /interno/* ──► fuentes aprobadas (feeds) ──► D1 noticias_recopiladas (7 días)
      │                                                          │
      └────────────── edición ──────────────► KV datos:1:noticias:{segmento}
                                                                 │
Consumidores ──► /v1/{servicio} (clave, cuota, ficha publicada) ─┘  solo lee KV
```

## Fichas de servicio: fuente única de verdad

Cada servicio tiene una ficha en D1 (`fichas_servicio`) que decide:

- **Ciclo de vida**: `borrador → en_pruebas → publicado ↔ pausado` (y vuelta a `en_pruebas`/`borrador`). Las transiciones válidas y sus requisitos están en `motivoRechazoTransicion()`:
  - salir de borrador exige un contrato Zod implementado;
  - publicar exige que la fuente no esté rechazada; una fuente externa sin aprobar solo se publica marcada como **datos de prueba**; un servicio de recopilación necesita al menos una fuente aprobada o la misma marca.
- **Respuesta pública**: borrador/en pruebas → 404 (no existe para el público); pausado → 503 `SERVICIO_SUSPENDIDO`.
- **Filtros públicos**: subconjunto de los que admite el contrato; un parámetro deshabilitado devuelve 400.
- **Catálogo y OpenAPI**: tras cada cambio se regenera el manifiesto KV `catalogo:1:publico`, que alimenta `GET /catalogo` y `GET /openapi.json` (generado en tiempo de ejecución y memorizado). El `documentacion/openapi.json` versionado refleja las fichas iniciales publicadas.

La ficha se lee en la misma consulta D1 que autentica la clave (un `LEFT JOIN`), así que no añade viajes. Los datos siguen saliendo solo de KV: **ninguna petición pública llama a proveedores externos**.

## Noticias: el primer vertical completo

1. **Recopilar**: solo fuentes `aprobado` del registro (`fuentes_noticias`). Antes de leer un feed se comprueba `robots.txt` (caché 24 h, RFC 9309). Lectura condicional (`ETag`/`Last-Modified`), reintentos acotados, tamaño máximo, presupuesto diario de llamadas y como mucho `MAXIMO_FUENTES_POR_CICLO` fuentes por disparo. Sin scraping HTML ni muros de pago.
2. **Construir**: análisis RSS 2.0/Atom/JSON Feed (rechaza DOCTYPE/ENTITY), normalización al contrato `esquemaNoticia`, ventana de 48 h, máx. 16 por fuente, deduplicado por enlace canónico y titular ≥ 84 %, exclusiones y clasificación por reglas editables (palabras, fuente, exclusión; sin expresiones regulares libres para evitar ReDoS). Solo se guarda titular, resumen breve (si la fuente lo permite), enlace y metadatos.
3. **Disponer**: una edición por segmento (`portada` y cada categoría) en KV; solo se reescribe si cambió o pasó media vigencia. La frescura de cada noticia se calcula al servir (vida media 12 h). Cada noticia lleva su fuente y la instantánea lista los medios para la atribución.

### CPU y entradas hostiles

El plan Free da 10 ms de CPU por invocación y todo texto de terceros es hostil. Por eso:

- El análisis de feeds y robots.txt no usa expresiones regulares con retroceso: recorre el texto con `indexOf` sobre una copia en minúsculas ASCII calculada una vez, con topes (60 elementos analizados por feed, 400 etiquetas por búsqueda, elementos de más de 64 KB descartados, 3 000 caracteres brutos por campo, feeds de hasta 1 MiB, robots con reglas de ≤ 512 caracteres y ≤ 10 comodines).
- Cada fuente se procesa aislada y su lectura se marca **antes** de leer: si una fuente agota la CPU, el siguiente disparo empieza por otra.
- Medición local (Node 24, `process.cpuUsage`, 60 repeticiones; orientativa, workerd puede diferir): feed realista de 514 KB con 200 elementos ≈ 4,4 ms; feed hostil de 1,5 MB sin cierres ≈ 5 ms; 1 MB de «<» en un elemento ≈ 8,6 ms; robots.txt patológico ≈ 1 ms. Por eso staging lee como mucho 2 fuentes por disparo (`MAXIMO_FUENTES_POR_CICLO`).
- Enfriamientos en la administración: «probar» 60 s por fuente, «recopilar» 5 min (en local `forzar: true` lo salta) y «publicar» 60 s.

### Por qué D1 guarda un conjunto de trabajo

KV Free admite 1 000 escrituras/día. Guardar cada noticia como clave las agotaría; por eso las noticias recopiladas viven 7 días en D1 (`noticias_recopiladas`) y KV solo recibe ediciones. Es una desviación consciente de «D1 solo para administración» que debe confirmar el dueño.

## Administración

- `/admin/v1` exige `Authorization: Bearer <SECRETO_ADMIN>` (comparación de hashes en tiempo constante; mínimo 40 caracteres y nunca el valor de ejemplo) y origen del portal (`ORIGENES_ADMIN`). El token se valida antes de tocar ningún Durable Object; los fallos se limitan a 10 por minuto e IP y las peticiones autenticadas a 120 por minuto, en la instancia `admin` del DO, separada de las cuotas públicas. Responde con `X-Robots-Tag: noindex`.
- Toda escritura deja un evento en `eventos_auditoria` con actor `operador-secreto`.
- Aprobar una fuente exige un resumen de sus términos (≥ 20 caracteres) y su URL (o la constancia de que la revisión previa no encontró página). Las 19 candidatas ya vienen revisadas (`documentacion/fuentes/noticias-terminos.md`) con un veredicto `recomendada`, `con_reservas` o `no_recomendada`; aprobar una `no_recomendada` exige `confirmarNoRecomendada: true`. «Aprobar recomendadas» aprueba en bloque, auditado y con enfriamiento de 30 s, las recomendadas (y, con `incluirConReservas`, las con reservas que tienen términos vistos); nunca las no recomendadas. Cambiar URL, uso permitido o permiso de imagen de una fuente aprobada la devuelve a `pendiente`.

| Método y ruta | Uso |
| --- | --- |
| `GET /sesion` | Comprueba el token |
| `GET/POST /servicios`, `GET/PUT /servicios/:id`, `POST /servicios/:id/ciclo` | Fichas y ciclo de vida |
| `GET/POST /fuentes`, `PUT /fuentes/:id`, `POST /fuentes/:id/estado`, `POST /fuentes/:id/probar` | Registro de fuentes y prueba en seco |
| `GET/POST /reglas`, `PUT/DELETE /reglas/:id` | Reglas de clasificación |
| `POST /fuentes/aprobar-recomendadas` | Aprobación en bloque de las recomendadas |
| `POST /noticias/ejecutar`, `POST /noticias/vista-previa`, `POST /noticias/publicar` | Recopilar ahora, ver la edición, publicarla |
| `POST /noticias/recopilar-y-publicar` | Los tres pasos en uno, con resumen (enfriamiento de 120 s) |
| `POST /catalogo/regenerar` | Rehace el manifiesto |
| `GET /ejecuciones?fuente=`, `GET /incidencias`, `GET /auditoria` | Registro de operación |

## Fuentes de ejemplo

En local, el host reservado `fixtures.maninhood.test` sirve los feeds de `pruebas/fixtures/noticias/` (titulares inventados, fechas relativas). Las fuentes con `es_ejemplo = 1` solo funcionan con `MODO=local` y marcan la edición como datos de prueba.

## Cómo enchufar un recolector nuevo

1. Contrato Zod en `paquetes/contratos/src/servicios/` y entrada en `contratosServicio`.
2. Ficha inicial (migración) en `borrador`.
3. Adaptador en `aplicaciones/recolectores/src/` de tipo feed, API JSON o HTML con selectores, usando `red.ts` y escribiendo instantáneas con el publicador.
4. Resolutor en `aplicaciones/api/src/servicios/` que solo lee KV.

La lista de candidatos (tasa de cambio, bolita, tiempo, apagones, recetas, efemérides, horóscopo) está en `documentacion/fuentes/referencia-chismecitos.md`.
