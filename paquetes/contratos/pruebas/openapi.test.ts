import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generarOpenApi } from '../src/openapi.ts';

// T20: la documentación versionada no puede divergir del contrato Zod.
describe('OpenAPI', () => {
  it('documentacion/openapi.json coincide con lo generado (ejecuta npm run documentacion:generar)', () => {
    const versionado = JSON.parse(readFileSync(new URL('../../../documentacion/openapi.json', import.meta.url), 'utf8'));
    expect(versionado).toEqual(JSON.parse(JSON.stringify(generarOpenApi())));
  });

  it('todas las rutas /v1 exigen X-API-Key', () => {
    const doc = generarOpenApi();
    for (const [ruta, operaciones] of Object.entries(doc.paths)) {
      if (ruta.startsWith('/v1/')) expect(operaciones.get.security).toEqual([{ claveApi: [] }]);
    }
  });
});
