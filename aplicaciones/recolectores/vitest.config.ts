import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// Recolectores probados en workerd con KV/D1 emulados y el mismo esquema que la API.
export default defineConfig(async () => {
  const migraciones = await readD1Migrations('../api/migraciones');
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.jsonc' },
        miniflare: { bindings: { TEST_MIGRACIONES: migraciones } },
      }),
    ],
    test: { setupFiles: ['./pruebas/preparar.ts'] },
  };
});
