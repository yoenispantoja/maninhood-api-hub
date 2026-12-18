import { describe, expect, it } from 'vitest';
import { esquemaRespuestaEstado, esquemaRespuestaError, generarOpenApi } from '@maninhood/contratos';
import { pedir } from './ayudantes.js';

describe('rutas públicas sin datos', () => {
  it('GET /estado responde 200 con el contrato y un id de petición', async () => {
    const r = await pedir('/estado');
    expect(r.status).toBe(200);
    expect(r.headers.get('X-Id-Peticion')).toBeTruthy();
    expect(esquemaRespuestaEstado.parse(await r.json()).datos.entorno).toBe('local');
  });

  it('GET /openapi.json sirve el mismo documento que el versionado', async () => {
    expect(await (await pedir('/openapi.json')).json()).toEqual(JSON.parse(JSON.stringify(generarOpenApi())));
  });

  it('rutas desconocidas → 404 con el sobre de error', async () => {
    const r = await pedir('/no-existe');
    expect(r.status).toBe(404);
    expect(esquemaRespuestaError.parse(await r.json()).error.codigo).toBe('RECURSO_NO_ENCONTRADO');
  });
});
