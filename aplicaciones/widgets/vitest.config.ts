import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { URL_API: JSON.stringify('http://api.prueba') },
  test: { environment: 'jsdom' },
});
