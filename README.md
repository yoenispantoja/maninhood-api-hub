# ManinHood API Hub

Catálogo de información popular mediante API REST y widgets embebibles, todo en español.
Producto independiente de ManinHood (no es el CMS `maninhood-api`).

> Estado: **Fases 0 a 4 completadas en local** (ver [ESTADO.md](ESTADO.md)). No hay nada desplegado
> ni servicios de datos activos. La especificación completa está en [documentacion/especificaciones/](documentacion/especificaciones/README.md).

## Requisitos

- Node.js **24 LTS** (válido también 22.22.3 o superior dentro de la rama 22).
- npm **11 o superior** (viene con Node 24). npm 10 falla al resolver las dependencias de Vitest.
- No hace falta cuenta de Cloudflare: KV, D1 y Durable Objects se emulan en local.

## Comandos (Windows PowerShell)

```powershell
# Solo la primera vez:
Set-Location 'D:\xampp2'
git clone https://github.com/yoenispantoja/maninhood-api-hub.git
Set-Location 'D:\xampp2\maninhood-api-hub'

npm ci            # instala exactamente lo del lockfile
npm run lint      # ESLint + comprobación de tipos (genera los tipos de Wrangler)
npm test          # Vitest; la API corre dentro de workerd con bindings emulados
npm run build     # empaqueta el Worker en aplicaciones/api/dist sin subir nada
npm run semilla   # D1/KV locales: migraciones, secretos, 2 claves, fichas, fuentes de ejemplo y fixtures
npm run dev       # API local en http://127.0.0.1:8787
npm run documentacion:generar   # regenera documentacion/openapi.json desde los esquemas Zod
```

`npm run semilla` crea `aplicaciones/api/.dev.vars` (Git lo ignora) con `SECRETO_CLAVES`,
`SECRETO_ADMIN` (token del panel de administración) y `SECRETO_INTERNO` (API ↔ recolectores, copiado a
`aplicaciones/recolectores/.dev.vars`), y muestra una sola vez una clave privada y otra pública.
`npm run semilla -- --conservar-claves` aplica migraciones y datos sin regenerar las claves. Con la API en marcha:

```powershell
curl.exe -i http://127.0.0.1:8787/estado
curl.exe -i -H "X-API-Key: <clave privada>" "http://127.0.0.1:8787/v1/hora?zonas=America/Havana,Europe/Madrid"
curl.exe -H "X-API-Key: <clave privada>" "http://127.0.0.1:8787/v1/efemerides?dia=22&mes=7"
```

Servicios disponibles en local: `/v1/hora` (cálculo local), `/v1/efemerides`, `/v1/divisas` y
`/v1/noticias` (estos tres solo con datos de prueba marcados como fixture). Qué servicios existen lo
deciden las fichas del motor (`documentacion/guias/motor-de-servicios.md`).

### Motor y administración

1. `npm run dev` (API) y `npm run dev:recolectores` (recolectores) en dos terminales: la API llama al
   recolector por el service binding local para «probar fuente», «recopilar» y «publicar».
2. `npm run dev:portal` y abre http://localhost:4200/admin (no aparece en el menú). Pega el
   `SECRETO_ADMIN` de `aplicaciones/api/.dev.vars`; se guarda solo en `sessionStorage` de esa pestaña.
3. Las fuentes de ejemplo (`ejemplo-*`) leen feeds inventados de `pruebas/fixtures/noticias/` y solo
   funcionan en local. Las fuentes reales quedan `pendiente` hasta que se revisen sus términos.

Sin panel: `curl.exe -X POST -H "Authorization: Bearer <SECRETO_ADMIN>" -H "Content-Type: application/json" -d "{}" http://127.0.0.1:8787/admin/v1/noticias/ejecutar`.

Portal (otra terminal): `npm run dev:portal` y abre http://localhost:4200. La consola usa la clave
pública que crea `npm run semilla` (autorizada para ese origen).

Widgets (otra terminal): `npm run dev:widgets` sirve http://127.0.0.1:8080/ejemplos/ (origen autorizado
para la clave pública de la semilla); sustituye CLAVE_PUBLICA en `ejemplos/index.html`. En el portal:
/widgets y /widgets/configurador/hora.

Recolector local (otra terminal): `npm run dev:recolectores` y luego
`curl.exe "http://127.0.0.1:8788/__scheduled?cron=17+*+*+*+*"` para simular el cron. Comparte el
estado local de la API (`--persist-to`) y publica divisas con el adaptador simulado. Referencia completa en `/openapi.json`.

Para desactivar la telemetría de Wrangler en la sesión: `$env:WRANGLER_SEND_METRICS = 'false'`
(la configuración del Worker ya la desactiva con `send_metrics: false`).

`npm run build` usa `wrangler deploy --dry-run`: solo genera el bundle, no contacta con Cloudflare.
No ejecutes `wrangler deploy`, `wrangler login` ni migraciones remotas sin autorización (11-DESPLIEGUE).

## Estructura

```text
aplicaciones/
  api/            Worker REST con Hono: rutas, seguridad (claves HMAC), cuotas (Durable Object),
                  instantáneas KV, migraciones D1 y script de semilla local
  portal/         Angular + Tailwind: inicio, catálogo, documentación, consola, estado
  widgets/        <mh-hub-widget>: Web Component nativo (dist/v1.js, ~4 KiB gzip)
  recolectores/   Worker programado: planificador, adaptadores, publicación en KV
paquetes/
  contratos/      Esquemas Zod del contrato público (fuente única de verdad)
pruebas/fixtures/ Datos ficticios identificados (efemérides 22/07)
documentacion/
  especificaciones/ Documentos 01–11 del producto (fuente de requisitos)
  guias/            Guías operativas: despliegue en staging, acceso de cuentas
  fuentes/          Fichas de cada fuente de datos (licencia, frecuencia, límites)
  archivo/          Versiones originales ya superadas, solo como referencia
  openapi.json      Contrato generado desde paquetes/contratos (no editar a mano)
recursos/
  marca/            Kit de marca oficial: logos, tema (marca.css, tokens.json), guía de uso
infraestructura/    .env.ejemplo con nombres ficticios
```

## Versiones fijadas (verificadas el 18/12/2026)

| Paquete | Versión | Motivo |
|---|---|---|
| TypeScript | ~6.0.3 | Angular 22 y typescript-eslint aún no admiten TypeScript 7 |
| Hono | ^5.0.3 | |
| Zod | ^4.6.7 | |
| Wrangler | ^4.176.0 | Requiere Node >= 22.19 |
| Vitest | ^5.1.2 | Con `@cloudflare/vitest-plugin` (sustituye al obsoleto `vitest-pool-workers`) |
| ESLint | ^10.17.0 | Configuración plana + typescript-eslint estricto |

Licencias de dependencias revisadas: MIT, Apache-2.0, BSD, ISC, BlueOak, CC0 y MPL-2.0. La única
LGPL (`@img/sharp-libvips`) llega a través de Miniflare, es solo de desarrollo y no entra en el bundle.
