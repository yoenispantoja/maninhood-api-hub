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

  it('GET /openapi.json sirve el documento versionado con su propio origen como servidor', async () => {
    const documento = (await (await pedir('/openapi.json')).json()) as { servers: { url: string }[] };
    const servidores = documento.servers;
    expect(servidores).toHaveLength(1);
    expect(servidores[0]?.url).toBe('http://local.test');
    expect({ ...documento, servers: undefined }).toEqual(JSON.parse(JSON.stringify({ ...generarOpenApi(), servers: undefined })));
  });

  it('rutas desconocidas → 404 con el sobre de error', async () => {
    const r = await pedir('/no-existe');
    expect(r.status).toBe(404);
    expect(esquemaRespuestaError.parse(await r.json()).error.codigo).toBe('RECURSO_NO_ENCONTRADO');
  });
});
