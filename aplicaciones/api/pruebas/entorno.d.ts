import type { D1Migration } from 'cloudflare:test';

declare global {
  namespace Cloudflare {
    interface Env {
      TEST_MIGRACIONES: D1Migration[];
      SECRETO_CLAVES: string;
    }
  }
}
