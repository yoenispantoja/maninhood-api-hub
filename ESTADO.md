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
- [ ] Fase 5: beta aislada.
- [ ] Fase 6: expansión/monetización bajo demanda.

## Pendientes antes de publicación

- Logo oficial y tokens verde HEX exactos (paleta especificada provisional).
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

## Matriz de pruebas (10-PRUEBAS)

- Cubiertas con pruebas automáticas: T01–T17, T20, T23, T25, T29, T30.
- Cubiertas también: T18, T19 (widgets).
- Parcial: T28 (portal revisado a 1440/375 px en claro; falta medir contraste y tablet).
- Pendientes: T21 (necesita cuentas); T22 (deportes); T24, T26, T27, T29 (staging/operación).

## Hallazgos a verificar

- Scalar 1.89 ignora `locale: 'es'` en la mayoría de textos: la referencia interactiva sale en inglés. El resto del portal está en español.
- Acceso de cuentas: falta decidir el mecanismo (invitación de un solo uso o proveedor de identidad gratuito). Sin eso, /mi-cuenta y /administracion no muestran datos.

- `America/Havana` el 18/12/2026: workerd (Wrangler 4.176) devuelve UTC−04:00 y Node 22.23 (tzdata 2026e) UTC−05:00. El servicio depende de la base IANA del entorno de ejecución; comprobar qué versión trae workerd y la normativa vigente en Cuba antes de publicar.

## Notas técnicas de Fase 0

- npm 10 falla (`Cannot read properties of null (reading 'edgesOut')`) al resolver los peers de Vitest: se exige npm >= 11 (`engines`).
- npm 11 bloquea scripts de instalación: `allowScripts` en package.json autoriza solo `workerd` y `esbuild` (binarios de Wrangler). Al actualizar sus versiones, ejecutar `npm install-scripts approve workerd esbuild`.
- `@cloudflare/vitest-pool-workers` está obsoleto; se usa `@cloudflare/vitest-plugin`.
- `worker-configuration.d.ts` se genera con `wrangler types` dentro de `npm run lint` y no se versiona.
- Portal Angular no creado aún (Fase 3); versiones compatibles anotadas en aplicaciones/portal/README.md.
- `/estado` vive fuera de `/v1` y no requiere clave: no lee almacenamiento ni datos.

## Siguiente acción exacta

Fase 5 (beta en Cloudflare) NO se inicia sin autorización expresa de Yoenis: requiere su cuenta de Cloudflare (plan Free), crear KV/D1/DO reales, secretos y decidir dominio/DNS. Decisiones pendientes:
1. Autorizar la Fase 5 y facilitar acceso a la cuenta de Cloudflare (o hacerlo él siguiendo 11-DESPLIEGUE).
2. Aprobar o no la fuente de divisas (documentacion/fuentes/divisas.md).
3. Método de acceso de cuentas (invitación de un solo uso o proveedor de identidad gratuito).
4. Logo oficial y colores HEX de ManinHood.
5. Verificar el desfase de America/Havana (ver «Hallazgos»).
