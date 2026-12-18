import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// Las pruebas corren dentro de workerd con KV, D1 y DO emulados (Miniflare),
// usando la misma configuración que wrangler dev. Sin red ni cuentas.
export default defineConfig({
  plugins: [cloudflareTest({ wrangler: { configPath: './wrangler.jsonc' } })],
});
