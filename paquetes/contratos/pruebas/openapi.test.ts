import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contratosServicio } from '../src/motor/contratos.ts';
import { generarOpenApi } from '../src/openapi.ts';

// T20: la documentación versionada no puede divergir del contrato Zod.
describe('OpenAPI', () => {
  it('documentacion/openapi.json coincide con lo generado (ejecuta npm run documentacion:generar)', () => {
    const versionado = JSON.parse(readFileSync(new URL('../../../documentacion/openapi.json', import.meta.url), 'utf8'));
    expect(versionado).toEqual(JSON.parse(JSON.stringify(generarOpenApi())));
  });

  it('los rótulos de subrecursos caben en el menú de la documentación', () => {
    const largos = Object.values(contratosServicio).flatMap((c) => Object.values(c.subrecursos ?? {}).map((s) => s.resumen)).filter((r) => r.length > 28);
    expect(largos).toEqual([]);
  });

  it('todas las rutas /v1 exigen X-API-Key', () => {
    const doc = generarOpenApi();
    for (const [ruta, operaciones] of Object.entries(doc.paths)) {
      if (ruta.startsWith('/v1/')) expect(operaciones.get.security).toEqual([{ claveApi: [] }]);
    }
  });
});
