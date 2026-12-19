# Fase 5: despliegue de staging (EJECUTADO el 18/12/2026)

Autorizado por Yoenis el 18/12/2026. Todo cabe en el plan **Free** de Cloudflare: no se activó
Workers Paid, tarjeta ni sobreconsumo. Sin DNS: solo `*.workers.dev` y `*.pages.dev`.
Los datos de staging son de prueba y no tienen garantía de disponibilidad.

## Recursos creados (cuenta de Yoenis, id `020557d22e5d714767522f0cb1f296cc`)

| Recurso | Nombre | Identificador / URL |
|---|---|---|
| KV | `maninhood-datos-staging` | `7e28e4cb01a94ebe8453f14d10ffa0ab` |
| D1 (WEUR) | `maninhood-registro-staging` | `699a438b-1f7d-4054-b0b2-b5790f93bca7` (migraciones 0001 y 0002 aplicadas) |
| Worker API | `maninhood-api-hub-api-staging` | https://maninhood-api-hub-api-staging.maninhood-api.workers.dev |
| Worker recolectores | `maninhood-api-hub-recolectores-staging` | sin URL pública; cron `17,47 * * * *`, recolección apagada |
| Durable Object | `GobernadorCuotas` (SQLite, `new_sqlite_classes`) | dentro del Worker de la API |
| Pages | `maninhood-api-hub` (rama de producción `main`) | https://maninhood-api-hub.pages.dev |
| Secreto | `SECRETO_CLAVES` (solo en el Worker de la API) | valor aleatorio de 32 bytes, no se guarda en Git |

El subdominio `workers.dev` de la cuenta es `maninhood-api` (se registró solo al primer despliegue).
Los IDs de KV/D1 no son secretos y están en `env.staging` de ambos `wrangler.jsonc`.

## Repetir o reconstruir (cada paso es repetible)

```bash
cd aplicaciones/api
npx wrangler d1 migrations apply maninhood-registro-staging --env staging --remote
npx wrangler deploy --env staging
cd ../recolectores && npx wrangler deploy --env staging

# Secreto: generado en local, subido por stdin y guardado en aplicaciones/api/.dev.vars.staging
# (ignorado por Git) porque la semilla necesita el mismo valor para calcular los hashes.
# Nunca se imprime. Para rotarlo hay que volver a ejecutar la semilla (invalida las claves).

cd ../api && npm run semilla:staging   # app de prueba + claves → aplicaciones/api/.claves-staging.txt (ignorado)

# Portal: build con la API de staging y publicación
npm run build:staging --workspace aplicaciones/portal
npx wrangler pages deploy aplicaciones/portal/dist/portal/browser --project-name maninhood-api-hub --branch main
```

- `npm run build:staging` usa `ng build -c staging` (sustituye `configuracion.ts` por
  `configuracion.staging.ts`) y compila los widgets con la URL de staging en un archivo aparte
  (`aplicaciones/widgets/dist/v1.staging.js`), de modo que el desarrollo local sigue apuntando a
  `http://127.0.0.1:8787`.
- `public/_redirects` hace que cualquier ruta de Angular sirva `index.html` en Pages.
- La primera creación del proyecto Pages necesitó `wrangler pages project create ... --force`
  (Wrangler propone delegar en Workers estático; se mantuvo Pages como estaba acordado).
- La app de prueba de staging admite los orígenes `https://maninhood-api-hub.pages.dev` y
  `http://localhost:4200`. No se cargaron fixtures en el KV de staging: solo `hora` está activo;
  efemérides y divisas siguen «pendiente» hasta aprobar fuente/licencia.

## Verificación realizada (18/12/2026)

- `GET /estado` → 200, `entorno: staging`, CORS `*`.
- `/v1/hora` sin clave → 401; con clave privada → 200 con `X-Cuota-Limite/Restante/Reinicio`.
- Clave pública sin `Origin` → 403; con origen ajeno → 403; con `https://maninhood-api-hub.pages.dev` → 200 con CORS exacto.
- `/openapi.json` → 200 con CORS `*`.
- Portal: `/`, `/servicios`, `/consola`, `/estado` → 200 (SPA), `/widgets/v1.js` y `/openapi.json` → 200; fuentes Sora, Instrument Sans y Fira Code cargadas; la página Estado muestra «Responde · entorno staging»; desde el origen pages.dev, `/v1/hora` con la clave pública → 200 sin errores en consola.
- Tras crear un recurso nuevo, workers.dev/pages.dev tardaron ~1–2 min en responder (TLS/522 transitorios).

Pendiente: revisar en el panel de Cloudflare el consumo diario (peticiones, KV, D1, DO) frente al plan Free
(T24, T26, T27, T29); la CLI no muestra métricas.

## Motor de servicios en staging (pendiente de autorización)

Antes de usar `/admin` en staging:

1. Migraciones remotas `0003_motor_servicios.sql` y `0004_fuentes_candidatas.sql`.
2. Secretos: `SECRETO_ADMIN` (64 hex, nunca el valor de ejemplo: la API lo rechaza) en la API y `SECRETO_INTERNO` en API y recolectores (`wrangler secret put … --env staging`).
3. Service binding `RECOLECTORES` y `ORIGENES_ADMIN` ya están en `wrangler.jsonc`; regenerar el manifiesto con `POST /admin/v1/catalogo/regenerar`.

Endurecimiento recomendado desde el panel de Cloudflare (la CLI no lo gestiona; plan Free):

- Regla WAF personalizada (Security → WAF → Custom rules): bloquear o desafiar `http.request.uri.path wildcard "/admin/v1/*"` cuando el país o la IP no sean los del operador. Así una avalancha contra la administración ni siquiera llega al Worker.
- La API ya limita los fallos de token a 10 por minuto e IP y 120 peticiones autenticadas por minuto, en una instancia del Durable Object separada de las cuotas públicas.

Limitación conocida: mientras el acceso sea por secreto compartido, la auditoría registra un único actor (`operador-secreto`); el login con rol de administrador lo sustituirá.

## Rollback

`npx wrangler rollback --env staging` para el Worker; las migraciones D1 son aditivas.
Borrar staging por completo: `wrangler delete --env staging` (API y recolectores), `wrangler pages project delete maninhood-api-hub`
y eliminar el KV y la D1 de staging.
