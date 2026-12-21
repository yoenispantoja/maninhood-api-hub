import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// Las pruebas corren dentro de workerd con KV, D1 y DO emulados (Miniflare),
// usando la misma configuración que wrangler dev. Sin red ni cuentas.
export default defineConfig(async () => {
  const migraciones = await readD1Migrations('./migraciones');
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.jsonc' },
        miniflare: {
          // Secreto exclusivo de pruebas; nunca se usa fuera de este entorno.
          bindings: { SECRETO_CLAVES: 'secreto-solo-para-pruebas-locales-0123456789', SECRETO_INGESTA_ZONADESTRIKE: 'secreto-ingesta-solo-para-pruebas-0123456789', TEST_MIGRACIONES: migraciones },
          // El recolector real no corre en estas pruebas: las de administración inyectan uno simulado.
          serviceBindings: { RECOLECTORES: () => new Response(JSON.stringify({ exito: false }), { status: 503 }) },
        },
      }),
    ],
    test: { setupFiles: ['./pruebas/preparar.ts'] },
  };
});
