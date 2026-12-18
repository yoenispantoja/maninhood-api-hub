# Estado del proyecto

Fecha inicial: 18/12/2026. **Estado: Fase 1 completada en local (18/12/2026). Nada desplegado; solo hora (cálculo local) y efemérides con fixtures.**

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
- [ ] Fase 2: recolección y primeros servicios autorizados.
- [ ] Fase 3: portal y consola.
- [ ] Fase 4: widgets.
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

## Matriz de pruebas (10-PRUEBAS)

- Cubiertas con pruebas automáticas: T01, T02, T03, T04, T05, T06, T08, T09, T10, T11, T12, T13, T14, T20, T23, T25, T30.
- Pendientes: T07, T15, T16 (recolección, Fase 2); T17–T19 (recolector y widgets); T21, T28 (portal); T22 (deportes); T24, T26, T27, T29 (staging/operación).

## Hallazgo a verificar

- `America/Havana` el 18/12/2026: workerd (Wrangler 4.176) devuelve UTC−04:00 y Node 22.23 (tzdata 2026e) UTC−05:00. El servicio depende de la base IANA del entorno de ejecución; comprobar qué versión trae workerd y la normativa vigente en Cuba antes de publicar.

## Notas técnicas de Fase 0

- npm 10 falla (`Cannot read properties of null (reading 'edgesOut')`) al resolver los peers de Vitest: se exige npm >= 11 (`engines`).
- npm 11 bloquea scripts de instalación: `allowScripts` en package.json autoriza solo `workerd` y `esbuild` (binarios de Wrangler). Al actualizar sus versiones, ejecutar `npm install-scripts approve workerd esbuild`.
- `@cloudflare/vitest-pool-workers` está obsoleto; se usa `@cloudflare/vitest-plugin`.
- `worker-configuration.d.ts` se genera con `wrangler types` dentro de `npm run lint` y no se versiona.
- Portal Angular no creado aún (Fase 3); versiones compatibles anotadas en aplicaciones/portal/README.md.
- `/estado` vive fuera de `/v1` y no requiere clave: no lee almacenamiento ni datos.

## Siguiente acción exacta

Fase 2: recolectores con adaptador mock, planificador, validación, publicación con respaldo y conservación del último válido (T07, T15, T16). Ningún proveedor real sin licencia verificada.
