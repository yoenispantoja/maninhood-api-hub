# Estado del proyecto

Fecha inicial: 18/12/2026. **Estado: Fases 0–4 completadas en local (18/12/2026). Nada desplegado. Servicios: hora (cálculo local); efemérides y divisas solo con fixtures. Portal y widgets locales. La Fase 5 necesita autorización y cuenta de Cloudflare.**

## Decisiones confirmadas por conversación

- [x] Marca ManinHood API Hub; mantiene ManinHood y API en el nombre.
- [x] Identidad verde ManinHood.
- [x] Producto independiente, no confundir con CMS maninhood-api.
- [x] API REST y widgets, servicios populares agrupados por dominio, filtros.
- [x] Todo en español, rutas y JSON incluidos.
- [x] API Keys obligatorias; cuotas y potencial monetización futura.
- [x] Datos propios precargados/caché; sin llamadas tripartitas de consumidores.
- [x] Priorizar lo gratuito, abierto y simple; proteger Hostinger Premium.
- [x] Propuesta técnica: TypeScript + Cloudflare Free y GitHub Actions, sin dependencia operativa de Hostinger.

## Fases

- [x] Fase 0: iniciar monorepo local (verificado: lint, test y build pasan).
- [x] Fase 1: núcleo + seguridad + vertical de prueba (verificado en local: 51 pruebas de API + 4 de contratos).
- [x] Fase 2: recolección (local, adaptador simulado). Ninguna fuente real aprobada todavía.
- [x] Fase 3: portal y consola (local). Cuenta y administración bloqueadas hasta decidir el método de acceso.
- [x] Fase 4: widgets (local; HTML plano y Angular verificados contra la API local).
- [x] Fase 5: beta aislada en staging DESPLEGADA el 18/12/2026 (Free; datos de prueba). API https://maninhood-api-hub-api-staging.maninhood-api.workers.dev · portal https://maninhood-api-hub.pages.dev. Falta medir consumo en el panel (T24, T26, T27, T29).
- [ ] Fase 6: expansión/monetización bajo demanda.

## Pendientes antes de publicación

- ~~Logo oficial y tokens verde HEX exactos~~: **resuelto** el 18/12/2026 con el brand kit 1.0 (`recursos/marca/`), aplicado al portal y a los widgets.
- Disponibilidad de nombre/subdominio, zona DNS y plan de asociación sin impacto.
- Cuotas efectivas de cuenta Cloudflare y GitHub, incluidas otras aplicaciones.
- Licencias y proveedores finales: cada integración es candidata.
- Autenticación de cuenta/invitación segura, soporte y política comercial; ninguna tarifa aprobada.
- Medición rendimiento, cobertura regional, consumo real y seguridad.
- Validar capacidad del DO central, operaciones por petición y política de frescura.

## Registro de sesiones (actualizar con hechos)

| Fecha | Fase | Cambios y comandos verificados | Resultado | Próxima acción |
|---|---|---|---|---|
| 18/12/2026 | Especificación | Documentos Markdown preparados | Pendiente código, despliegue y verificación de cuenta | Abrir carpeta nueva en Claude y ejecutar Fase 0 |
| 18/12/2026 | Fase 0 | Monorepo npm workspaces (`paquetes/contratos`, `aplicaciones/api`); TS 6.0 estricto; ESLint 10; Worker Hono 5 con `/estado` y 404 con sobre de error; KV/D1/DO SQLite emulados (`wrangler.jsonc` con IDs ficticios, `workers_dev` y `preview_urls` desactivados, sin telemetría); CI solo en PR/manual con acciones fijadas por SHA. Comandos: `npm ci`, `npm run lint`, `npm test`, `npm run build` (dry-run), `wrangler dev` + curl a `/estado` | Lint y tipos OK; 7/7 pruebas (2 contratos, 5 API en workerd: estado, 404, KV, D1, DO); bundle 47 KiB (12 KiB gzip). Verificado en Linux con Node 22.23 y npm 11.21; falta confirmarlo en Windows | Fase 1 |

| 18/12/2026 | Fase 1 | Migración D1 `0001_inicial.sql`; claves `mhhub_live_`/`mhhub_pub_` con HMAC-SHA-256 (`SECRETO_CLAVES`); `RegistroCredenciales` D1 en una consulta; `GobernadorCuotas` DO SQLite con transacción síncrona (global/día, app/día, subcuota pública, app/minuto, retención 90 días); `/v1/hora` (Intl/IANA) y `/v1/efemerides` (KV + frescura); ETag/304 con cuota; CORS solo para orígenes registrados de claves públicas; OpenAPI 3.1 generado desde Zod en `documentacion/openapi.json` y servido en `/openapi.json`; `npm run semilla` para el entorno local. Comandos: `npm run lint`, `npm test`, `npm run build`, `npm run semilla` + `wrangler dev` + curl | 55/55 pruebas. Cubiertas T01–T06, T08–T14, T20, T23, T25, T30. curl local: 200 con cuota, 401 sin clave, 403 pública sin origen, 200 con origen registrado. Bundle minificado 509 KiB (114 KiB gzip) | Fase 2 |
| 18/12/2026 | Fase 2 | Workspace `aplicaciones/recolectores` (Worker con cron `17,47 * * * *`, bundle separado de la API); adaptador simulado de divisas; lectura segura anti-SSRF (`red.ts`); reintentos acotados con Retry-After; bloqueo de solapes con índice único parcial en D1 (migración 0002); presupuesto diario de llamadas/escrituras; publicación con respaldo y sin escritura si no hay cambios; interruptor global. Servicio `/v1/divisas` (tasas cruzadas desde EUR). Ficha `documentacion/fuentes/divisas.md`. Corregido fallo de `prefijoVisible` (podía mostrar casi toda la clave si el sufijo contenía «_»; lo detectó T25) | 79/79 pruebas (4 contratos, 55 API, 20 recolectores). Prueba local: `wrangler dev --test-scheduled` publicó divisas y el segundo disparo devolvió «no le toca» | Fase 3 |
| 18/12/2026 | Fase 3 | Workspace `aplicaciones/portal` (Angular 22, zoneless, Tailwind 4, rutas lazy): inicio, servicios (búsqueda y filtro), documentación generada desde `openapi.json` (parámetros, respuestas y ejemplos curl/JS/Angular/Python/PHP), referencia Scalar autohospedada (sin telemetría, proxy, IA ni herramientas de Scalar), consola con clave pública escrita por el usuario y no guardada, estado, acceso (alta cerrada), términos/privacidad en borrador, tema claro/oscuro con tokens provisionales. API: CORS abierto solo en `/estado` y `/openapi.json` | 84/84 pruebas (5 nuevas del portal). Build inicial 267 kB (71 kB transferidos). Revisado con capturas a 1440 y 375 px | Fase 4 |
| 18/12/2026 | Fase 4 | Workspace `aplicaciones/widgets`: `<mh-hub-widget>` con Shadow DOM (hora, divisas, efemérides), atributos en lista permitida, rechazo de claves privadas, color con contraste mínimo, consulta solo si es visible, pausa en pestaña oculta, limpieza al retirarse, Retry-After, parada ante 401/403, deduplicación y memoria por clave+consulta con ETag, render con textContent y enlaces solo https, modo `demostracion` sin red. Bundle `dist/v1.js` 4,2 KiB gzip (límite 30). Portal: galería /widgets y configurador /widgets/configurador/:servicio con vista previa escritorio/móvil y fragmento escapado | 101/101 pruebas (10 widgets, 6 portal). Integración real: página HTML en http://127.0.0.1:8080 con clave pública de la semilla mostró hora, divisas y efemérides desde la API local; el portal Angular usa el mismo bundle | Fase 5 (requiere autorización) |
| 18/12/2026 | Fase 5 (preparación) | `env.staging` en wrangler de API y recolectores (workers.dev, KV/D1 propios, límites menores, sin DNS); guía `documentacion/guias/despliegue-staging.md`; fichas BCU/BCC; diseño de acceso; prueba de Habana UTC−4. Comandos: `wrangler deploy --dry-run --env staging` (ambos), `npm test` (api) | Dry-run correcto en ambos; 55/55 pruebas de API. Nada creado en Cloudflare | Acceso a Cloudflare y carpeta assets |
| 18/12/2026 | Identidad de marca + verificación en Windows | Brand kit 1.0 aplicado: logos/iconos/manifest en `aplicaciones/portal/public/`, `marca.css` y `tailwind-theme.css` importados una vez en `styles.css` (tokens provisionales eliminados; componentes con utilidades `mh-*`); logo claro/oscuro según tema (`data-theme`), icono con texto accesible en móvil; favicon SVG/ICO; widgets con valores del kit en línea (Shadow DOM), color por defecto #0B7A70. Comandos: `npm ci`, `npm run lint`, `npm test`, `npm run build`; capturas con servidor estático local a 1440 y 375 px, claro y oscuro | Lint y tipos OK; 95/95 pruebas (4 contratos, 55 API, 10 widgets, 20 recolectores, 6 portal); build OK (portal 272 kB inicial, 72 kB transferidos; `dist/v1.js` 4,2 KiB gzip). Contraste medido: botón primario 5,21:1 (claro) y 10,45:1 (oscuro); texto 19,4:1 y 16,4:1; secundario 6,4:1 y 10,1:1. Windows: sin fallos de scripts; `npm ci` (npm 12.0.2) necesita varios GB libres (con 432 MB falló con ENOSPC; con ~9 GB tardó unos 7 min) | Fase 5: acceso a Cloudflare |
| 18/12/2026 | Rediseño visual del portal | Cabecera fija (transparente sobre banda oscura, sólida al hacer scroll; menú móvil con aria-expanded, Esc y foco atrapado), portada oscura con fondo SVG/CSS original (rejilla, red de nodos, resplandores, paralaje), tarjeta de código en vivo, cinta de pila técnica con Pausar, servicios en tarjetas con iconos, cifras reales con contador (8 servicios, 3 widgets, 4,2 KiB, 0 llamadas a terceros), «Cómo funciona» 01–04, widgets en modo demostración, banda final y pie completo en todas las páginas. Páginas interiores con banda oscura compacta, tarjetas con elevación e iconos. Contenedor ancho (máx. 1600 px, márgenes fluidos); solo prosa legal a 75ch. Directivas propias `mhRevelar`/`mhParalaje`, `mh-contador`, iconos SVG en línea; sin dependencias nuevas ni peticiones externas; todo el movimiento respeta prefers-reduced-motion (verificado: sin cinta, sin paralaje, contenido visible). Presupuesto de aviso inicial subido a 330 kB. Capturas CDP con Chrome a 1440 y 375 px, claro/oscuro, en `rediseno/` del scratchpad. Corregido desbordamiento horizontal móvil (caption sr-only fuera del contenedor con scroll y rejillas sin min-w-0) | `npm run lint` OK; 95/95 pruebas; build OK (inicial 309,8 kB raw, 80 kB transferidos, antes 272 kB) | Fase 5: acceso a Cloudflare |
| 18/12/2026 | Rediseño visual, ronda 2 | Tipografías de marca autoalojadas (Sora, Instrument Sans y Fira Code variables, solo latin/latin-ext, `font-display: swap`, 2 preloads; OFL) en `public/assets/fuentes/` + `estilos/fuentes.css`: verificado en navegador que h1=Sora, body=Instrument Sans, code=Fira Code y las 4 caras cargadas (Segoe UI ya no se usa). Escala tipográfica: h1 800 con tracking −0,04 em, h2 700, h3 650. Iconos propios sustituidos por Lucide (ISC, paquete `lucide`, importación por icono y tree-shaking; `@lucide/angular` descartado: agotaba la memoria de esbuild). Tres fotos Unsplash (licencia comprobada en cada página) optimizadas a AVIF/WebP con 3 anchos y `srcset` en `public/assets/imagenes/` + `CREDITOS.md`; usadas en hero (bajo capa oscura), cifras y sección de widgets. Crédito retirado del pie a petición de Yoenis (la licencia Unsplash no lo exige; ISC y OFL se cumplen con los avisos en CREDITOS.md, LICENCIAS-TERCEROS.md y junto a las fuentes). Ilustraciones SVG propias: pila isométrica widgets → API → instantáneas (paquetes animados solo sin movimiento reducido) y cuatro viñetas de «Cómo funciona». Estado de servicio con iconos. Notas: `LICENCIAS-TERCEROS.md` | `npm run lint` OK; 95/95 pruebas; build OK (inicial 323 kB raw, 82,5 kB transferidos; fuentes e imágenes son estáticos fuera del JS) | Fase 5: acceso a Cloudflare |
| 18/12/2026 | Fase 5: staging | Creados KV `maninhood-datos-staging`, D1 `maninhood-registro-staging` (WEUR, migraciones 0001–0002), Workers API y recolectores (`--env staging`, DO SQLite con `new_sqlite_classes`, confirmado Free en la documentación), secreto `SECRETO_CLAVES` por stdin, proyecto Pages `maninhood-api-hub`. Subdominio workers.dev `maninhood-api` (registrado solo al desplegar). `npm run semilla:staging` (app de prueba con clave privada y pública; claves solo en `.claves-staging.txt`, ignorado). Portal: `ng build -c staging` + widgets con URL de staging en archivo aparte (`npm run build:staging`), `_redirects` SPA. Comandos: `wrangler kv namespace create`, `d1 create`, `d1 migrations apply --remote`, `secret put`, `deploy --env staging` ×2, `pages project create --force`, `pages deploy`, `npm run lint`, `npm test`, `npm run build` | `/estado` 200 staging; `/v1/hora` sin clave 401, con privada 200 con cuota, pública sin origen 403, con origen pages.dev 200 y CORS exacto; portal y SPA 200; fuentes cargadas; consola sin errores. Lint OK; 95/95 pruebas; build OK. Plan Free: sin pasar a Paid ni tarjeta; uso observado ~15 peticiones a la API (cuota del día 200/app); sin métricas de panel por CLI. Descubrimientos: Wrangler delega `pages project create` en Workers salvo `--force`; los dominios nuevos dan TLS/522 durante ~1–2 min | Revisar consumo en el panel; aprobar fuentes de efemérides/divisas; activar recolección solo con fuente aprobada |
| 19/12/2026 | Motor de servicios + vertical de noticias | Fichas de servicio en D1 (`0003_motor_servicios.sql`) como fuente única de ciclo de vida, filtros, catálogo (`GET /catalogo`) y OpenAPI en tiempo de ejecución (manifiesto KV `catalogo:1:publico`); efemérides y divisas pasan a `en_pruebas` en entornos nuevos (la semilla local las publica); `/admin/v1` con `SECRETO_ADMIN` (hash + comparación en tiempo constante), CORS `ORIGENES_ADMIN`, 120 peticiones/min en el DO y auditoría en `eventos_auditoria`; registro de fuentes de noticias con 19 candidatas en `pendiente` (`0004_fuentes_candidatas.sql`, estudio de Chismecitos en `documentacion/fuentes/referencia-chismecitos.md`) y 15 reglas iniciales; recolectores: lector RSS/Atom/JSON Feed con robots.txt, lectura condicional y presupuesto, normalización, deduplicado ≥ 84 %, clasificación por reglas, ediciones por segmento en KV, rutas `/interno/*` con `SECRETO_INTERNO` vía service binding; `/v1/noticias` (categoria, fuente, etiqueta, fecha, q). Host de fixtures `fixtures.maninhood.test` solo en local. Verificado de punta a punta en local con `wrangler dev` (API 8787 + recolectores 8788): probar fuente → recopilar (3 fuentes de ejemplo, 7 aceptadas, 1 duplicada) → `/v1/noticias?categoria=deportes` y `?q=apagones` correctos y marcados como fixture. Guía `documentacion/guias/motor-de-servicios.md` | `npm run lint` OK; pruebas: contratos 4, API 81, portal 10, recolectores 39, widgets 6 (140/140); `npm run build` OK (dry-run) | Panel `/admin` en el portal; revisión de términos de las fuentes candidatas por Yoenis |

## Matriz de pruebas (10-PRUEBAS)

- Cubiertas con pruebas automáticas: T01–T17, T20, T23, T25, T29, T30.
- Cubiertas también: T18, T19 (widgets).
- Parcial: T28 (portal revisado a 1440/375 px en claro; falta medir contraste y tablet).
- Pendientes: T21 (necesita cuentas); T22 (deportes); T24, T26, T27, T29 (staging/operación).

## Hallazgos a verificar

- Scalar 1.89 ignora `locale: 'es'` en la mayoría de textos: la referencia interactiva sale en inglés. El resto del portal está en español.
- Acceso de cuentas: decidido (redes sociales + registro clásico). Diseño en `documentacion/guias/acceso-cuentas.md`; falta implementarlo y elegir correo transaccional gratuito.

- `America/Havana`: **resuelto**. Yoenis confirmó el 18/12/2026 que La Habana está en UTC−4, como devuelve workerd. Node 22.23 (tzdata 2026e) da −05:00 y no se usa en producción. La prueba de `/v1/hora` exige `-04:00` para detectar cambios de la base IANA.

## Notas técnicas de Fase 0

- npm 10 falla (`Cannot read properties of null (reading 'edgesOut')`) al resolver los peers de Vitest: se exige npm >= 11 (`engines`).
- npm 11 bloquea scripts de instalación: `allowScripts` en package.json autoriza solo `workerd` y `esbuild` (binarios de Wrangler). Al actualizar sus versiones, ejecutar `npm install-scripts approve workerd esbuild`.
- `@cloudflare/vitest-pool-workers` está obsoleto; se usa `@cloudflare/vitest-plugin`.
- `worker-configuration.d.ts` se genera con `wrangler types` dentro de `npm run lint` y no se versiona.
- Portal Angular no creado aún (Fase 3); versiones compatibles anotadas en aplicaciones/portal/README.md.
- `/estado` vive fuera de `/v1` y no requiere clave: no lee almacenamiento ni datos.

## Siguiente acción exacta

Respuestas de Yoenis (18/12/2026): Habana UTC−4 correcto; divisas del BCU y del BCC (no BCE); Fase 5 autorizada; acceso con redes sociales o registro clásico; logo y colores en una carpeta `assets` que aún no he recibido.

Hecho tras esas respuestas: fichas BCU/BCC (`documentacion/fuentes/divisas.md`), diseño de acceso (`documentacion/guias/acceso-cuentas.md`), `env.staging` en ambos Workers y guía `documentacion/guias/despliegue-staging.md` (dry-run verificado).

Pendiente de Yoenis (motor, 19/12/2026):
- Revisar términos y aprobar o rechazar en `/admin` las 19 fuentes de noticias candidatas (todas `pendiente`; las URL de Cubadebate, Granma y elTOQUE están sin verificar; elTOQUE prohíbe el uso automatizado: no recomendada).
- Confirmar la desviación «D1 guarda las noticias recopiladas 7 días» (KV Free no aguanta una escritura por noticia).
- Antes de desplegar el motor en staging: migraciones 0003–0004 remotas, secretos `SECRETO_ADMIN` y `SECRETO_INTERNO` en ambos Workers, service binding y regenerar el manifiesto. Sin autorización no se toca.

Pendiente de Yoenis (anterior):
1. Acceso a Cloudflare (opción a o b de la guía de staging). Sin él no se crea nada real.
2. ~~Carpeta `assets`~~: recibida el 18/12/2026; el kit está en `recursos/marca/` y ya está aplicado al portal y a los widgets.
3. Condiciones de uso del BCU y canal oficial del BCC (o permiso escrito) para aprobar las fuentes.
4. Apps OAuth de Google/GitHub y proveedor de correo gratuito para el registro clásico.
