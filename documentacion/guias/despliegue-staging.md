# Fase 5: despliegue de staging (preparado, sin ejecutar)

Autorizado por Yoenis el 18/12/2026. **Nada se ha creado todavía en Cloudflare**: falta
acceso a su cuenta (plan Free). Todo cabe en el plan gratuito; no se activa Workers Paid,
tarjeta ni sobreconsumo. Sin DNS: staging usa solo `*.workers.dev` y `*.pages.dev`.

## Qué ya está listo en el repositorio

- `env.staging` en `aplicaciones/api/wrangler.jsonc` (`workers_dev` activo, límite
  global 1000/día) y en `aplicaciones/recolectores/wrangler.jsonc` (sin URL pública,
  recolección apagada). Comprobado con `wrangler deploy --dry-run --env staging`.
- KV y D1 propios de staging con IDs `REEMPLAZAR_*`.

## Pasos (en orden; cada uno se puede repetir sin daño)

```bash
cd aplicaciones/api
npx wrangler login                                   # Yoenis, en su PC
npx wrangler kv namespace create maninhood-datos-staging
npx wrangler d1 create maninhood-registro-staging
# → copiar los dos IDs en ambos wrangler.jsonc (env.staging) y hacer commit
npx wrangler d1 migrations apply maninhood-registro-staging --env staging --remote
npx wrangler secret put SECRETO_CLAVES --env staging  # valor aleatorio de 32 bytes, no se guarda en Git
npx wrangler deploy --env staging
cd ../recolectores && npx wrangler deploy --env staging
```

Portal y widgets: construir con la URL `https://maninhood-api-hub-api-staging.<subdominio>.workers.dev`
(`MH_URL_API` para widgets; `aplicaciones/portal/src/app/nucleo/configuracion.ts` para el portal) y
publicar con `npx wrangler pages deploy aplicaciones/portal/dist/portal/browser --project-name maninhood-api-hub`.

## Verificación tras desplegar (T21, T24, T26, T27, T29)

- `GET /estado` → 200 y `entorno: staging`.
- `/v1/hora` sin clave → 401; con clave de staging → 200 con cabeceras de cuota.
- Revisar en el panel de Cloudflare el consumo del día (peticiones, KV, D1, DO) frente al plan Free.

## Rollback

`npx wrangler rollback --env staging` para el Worker; las migraciones D1 son aditivas.
Borrar staging por completo: `wrangler delete --env staging` y eliminar KV/D1 de staging.

## Acceso a la cuenta (lo elige Yoenis)

a) Él ejecuta `npx wrangler login` en su PC y yo lanzo los comandos con Remote Control.
b) Un token de API limitado a la cuenta (Workers Scripts, KV, D1, Pages: editar), guardado
   como secreto del entorno, nunca en el chat ni en Git.
