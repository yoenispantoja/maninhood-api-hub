import { applyD1Migrations } from 'cloudflare:test';
import { env } from 'cloudflare:workers';

// Cada archivo de pruebas parte de un D1 con las migraciones aplicadas.
await applyD1Migrations(env.REGISTRO_D1, env.TEST_MIGRACIONES);
