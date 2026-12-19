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

### Por qué D1 guarda un conjunto de trabajo

KV Free admite 1 000 escrituras/día. Guardar cada noticia como clave las agotaría; por eso las noticias recopiladas viven 7 días en D1 (`noticias_recopiladas`) y KV solo recibe ediciones. Es una desviación consciente de «D1 solo para administración» que debe confirmar el dueño.

## Administración

- `/admin/v1` exige `Authorization: Bearer <SECRETO_ADMIN>` (comparación de hashes en tiempo constante; mínimo 32 caracteres), origen del portal (`ORIGENES_ADMIN`), límite global de 120 peticiones/min (cuenta también los fallos) y responde con `X-Robots-Tag: noindex`.
- Toda escritura deja un evento en `eventos_auditoria` con actor `operador-secreto`.
- Aprobar una fuente exige URL de términos y notas de revisión (≥ 20 caracteres), salvo las de ejemplo. Cambiar URL, uso permitido o permiso de imagen de una fuente aprobada la devuelve a `pendiente`.

| Método y ruta | Uso |
| --- | --- |
| `GET /sesion` | Comprueba el token |
| `GET/POST /servicios`, `GET/PUT /servicios/:id`, `POST /servicios/:id/ciclo` | Fichas y ciclo de vida |
| `GET/POST /fuentes`, `PUT /fuentes/:id`, `POST /fuentes/:id/estado`, `POST /fuentes/:id/probar` | Registro de fuentes y prueba en seco |
| `GET/POST /reglas`, `PUT/DELETE /reglas/:id` | Reglas de clasificación |
| `POST /noticias/ejecutar`, `POST /noticias/vista-previa`, `POST /noticias/publicar` | Recopilar ahora, ver la edición, publicarla |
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
