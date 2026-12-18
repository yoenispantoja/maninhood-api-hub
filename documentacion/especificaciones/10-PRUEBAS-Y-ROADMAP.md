# 10. Roadmap, calidad y criterios de aceptación

## Desarrollo por fases (sin calendario rígido)

### Fase 0 — Preparación local

- Verificar carpeta nueva y no existente en ruta equivocada. Inicializar git local y npm workspaces sin push remoto.
- Comprobar versiones/compatibilidad de Angular, Node LTS, Hono, Zod, Wrangler, Scalar. Verificar licencias dependencias.
- Crear estructura, lockfile, TypeScript estricto, scripts y entornos locales de Workers/D1/KV/DO simulados. Documentar comandos de Windows.
- Preparar README práctico y actualizar ESTADO.md.
- Entregable: npm install (o npm ci), lint/test/build local pasan; no DNS/deploy/gasto.

### Fase 1 — Núcleo REST y seguridad

- Middleware central, contratos, errores, limitación, credenciales fixture local, migraciones D1, gobernador DO SQLite, repositorio de datos y caché abstraído.
- Implementar hora y efemérides fixture; datos protegidos, selección de campos, ETag, vigencia. No recolectores reales.
- OpenAPI inicial coherente; pruebas antielusión de clave/cuota/cache. Demostración local por curl.
- Entregable: vertical completa local; 401/403/429/503 correctos, 0 egress proveedor, cuota atómica y revocación. Quitar cualquier key demo de producción.

### Fase 2 — Recopilación y servicios

- Adaptador mock, planificador, validación, almacenamiento, respaldo, estado, límite de trabajo. Verificar fuentes una por una.
- Prioridad: divisas internacionales, tiempo limitado, noticias y deportes de jornada; bolita solo fuente autorizada. Otros catálogos según 03.
- Entregable: fixtures separados, fuentes aprobadas documentadas, última versión válida protegida, no datos inventados; fallos y reintentos acotados.
- No convertir servicio «pendiente» en activo por cumplir cantidad.

### Fase 3 — Portal español

Inicio, catálogo, documentación Scalar, consola, área de cuenta e invitación; diseño verde, responsive. Admin mínimo para activar/desactivar, ver cuotas y fuentes. Acceso seguro y sin proveedores de pago. Entregable: build estático, pruebas de rutas, a11y, estados reales; docs y contrato coinciden.

### Fase 4 — Widgets

Núcleo nativo, primer widget hora, divisas/meteorología/noticias si activos, configurador y snippet. Probar autenticación pública, restricciones, carga ligera, errores, suspensión, no doble petición. Entregable: integración HTML y Angular verificadas en local.

### Fase 5 — Beta de Cloudflare

Solo tras autorización: cuentas, entorno staging, pruebas pequeñas, presupuesto Free y DNS. Primeras 20 aplicaciones invitadas o menos; capacidad y políticas de 06/09 ajustadas en base a datos. Probar acceso desde Cuba/Uruguay/Miami/España con colaboradores que acepten; no garantizar cobertura sin prueba. Publicar beta con servicios validados, sin compromisos SLA.
- Entregable: informe de carga real, cuota por dimensión, rollback, soporte, logging, salud, copia y restauración.

### Fase 6 — Escalar según demanda

Ampliar catálogos, optimizar caché, partición de contadores solo si necesaria, SDK, autoservicio de altas, planes de pago si Yoenis aprueba. Antes de facturar, revisar licencias comerciales, exactitud contable, términos y fiscalidad. No activar recursos pagos automáticamente.

## Matriz de pruebas obligatoria

| ID | Escenario | Resultado esperado |
|---|---|---|
| T01 | GET sin clave con datos cacheados | 401, no datos |
| T02 | Clave revocada con caché caliente | 401 después de revocación |
| T03 | Clave de otra app/servicio/origen | 403, no datos ni metadatos protegidos |
| T04 | N peticiones concurrentes con cuota 10 | Máximo 10 admitidas; resto 429 |
| T05 | Cuota global agotada | 429, ningún fallback |
| T06 | D1/DO no disponible | 503, fail-closed antes de caché |
| T07 | Proveedor caído/JSON inválido | Recolector conserva último válido |
| T08 | Snapshot caducado pero permitido | 200 con desactualizado/advertencia |
| T09 | Snapshot supera antigüedad máxima | 503 |
| T10 | Petición pública repetida/hits/misses | 0 fetch a proveedores/Hostinger |
| T11 | Filtros inválidos, excesivos o desconocidos | 400/422 temprano; consulta acotada |
| T12 | ETag idéntico y clave válida | 304 sin cuerpo, cuota consumida |
| T13 | ETag idéntico sin clave | 401 |
| T14 | 2 aplicaciones consultan mismo contenido | Payload compartible; cuotas/cabeceras independientes |
| T15 | Publicación simultánea/propagación retrasada | Sin JSON parcial, versiones coherentes |
| T16 | Cron solapado, timeout o Retry-After | Sin ciclo infinito; respeta presupuesto |
| T17 | Origen malicioso, URL/script en una noticia | Rechazo/sanitización; sin XSS/SSRF |
| T18 | Widget inactivo/oculto/retirado | Sin polling ni listener huérfano |
| T19 | Widget no autorizado/429 | Parada o espera, sin clave privada |
| T20 | Documentación/OpenAPI | Schemas, requisitos y ejemplos coinciden |
| T21 | Panel usuario accede a otro proyecto | Denegado, sin secretos |
| T22 | Datos deportivos sin marcador / liga no cubierta | null y cobertura parcial, no marcador falso |
| T23 | Cambio de día UTC / DST / año bisiesto | Fecha correcta; cuota y calendario coherentes |
| T24 | DNS/producción no configurados | Funciona local/staging sin afectar sitios |
| T25 | Escape de claves y repositorios | Secretos ausentes del bundle, logs, git |
| T26 | Restauración/rollback | Código y datos compatibles recuperables |
| T27 | Control de costes | Sin alta automática de productos pagos; guarda margen |
| T28 | Responsive/teclado/contraste | UI usable 375/768/1440, español, tema verde |
| T29 | Atribución/licencia no aprobada | Fuente no se publica |
| T30 | Caché interna intentada por URL directa | No acceso a instantáneas privadas |

## Medición

Vitest para lógica, integración con Wrangler local/Miniflare y D1/DO de prueba; fixtures identificados. k6 local para concurrencia, tamaños, p50/p95/p99, tasa de errores; no bombardear producción ni consumir gratuitamente a proveedores sin permiso. Medir Worker CPU con entorno staging mínimo controlado, invocaciones, D1 filas leídas/escritas, DO duración/filas y KV lecturas/escrituras. Verificar retención y expiración. Si objetivo p95 no se cumple, medir cuello de botella antes de incorporar más capas.

Definición de terminado: cambios revisados, tests ejecutados, build comprobado, docs actualizadas, sin costes ni accesos nuevos, comentarios útiles en español, ESTADO.md actualizado, restricciones cumplidas. No indicar «todo funcionando» si solo hay mocks.
