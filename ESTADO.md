# Estado del proyecto

Fecha inicial: 18/12/2026. **Estado: Fase 0 completada en local (18/12/2026). Nada desplegado; sin servicios de datos.**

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
- [ ] Fase 1: núcleo + seguridad + vertical de prueba.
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
| 18/12/2026 | Fase 0 | Monorepo npm workspaces (`paquetes/contratos`, `aplicaciones/api`); TS 6.0 estricto; ESLint 10; Worker Hono 5 con `/estado` y 404 con sobre de error; KV/D1/DO SQLite emulados (`wrangler.jsonc` con IDs ficticios, `workers_dev` y `preview_urls` desactivados, sin telemetría); CI solo en PR/manual con acciones fijadas por SHA. Comandos: `npm ci`, `npm run lint`, `npm test`, `npm run build` (dry-run), `wrangler dev` + curl a `/estado` | Lint y tipos OK; 7/7 pruebas (2 contratos, 5 API en workerd: estado, 404, KV, D1, DO); bundle 47 KiB (12 KiB gzip). Verificado en Linux con Node 22.23 y npm 11.21; falta confirmarlo en Windows | Yoenis: `npm ci` + `npm test` en D:\xampp2. Luego Fase 1 |

## Notas técnicas de Fase 0

- npm 10 falla (`Cannot read properties of null (reading 'edgesOut')`) al resolver los peers de Vitest: se exige npm >= 11 (`engines`).
- npm 11 bloquea scripts de instalación: `allowScripts` en package.json autoriza solo `workerd` y `esbuild` (binarios de Wrangler). Al actualizar sus versiones, ejecutar `npm install-scripts approve workerd esbuild`.
- `@cloudflare/vitest-pool-workers` está obsoleto; se usa `@cloudflare/vitest-plugin`.
- `worker-configuration.d.ts` se genera con `wrangler types` dentro de `npm run lint` y no se versiona.
- Portal Angular no creado aún (Fase 3); versiones compatibles anotadas en aplicaciones/portal/README.md.
- `/estado` vive fuera de `/v1` y no requiere clave: no lee almacenamiento ni datos.

## Siguiente acción exacta

Fase 1 (pendiente de aprobación de Yoenis): migración D1 inicial, middleware de clave/cuota fail-closed, gobernador DO atómico, servicio `hora` con fixtures y OpenAPI generado desde los contratos. Leer 04, 05 y 06 antes de empezar.
