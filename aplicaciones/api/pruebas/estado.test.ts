import { exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { esquemaRespuestaEstado, esquemaRespuestaError } from '@maninhood/contratos';

const base = 'http://local.test';

describe('GET /estado', () => {
  it('responde 200 con el contrato de estado y un id de petición', async () => {
    const respuesta = await exports.default.fetch(`${base}/estado`);
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get('X-Id-Peticion')).toBeTruthy();
    const cuerpo = esquemaRespuestaEstado.parse(await respuesta.json());
    expect(cuerpo.datos.entorno).toBe('local');
  });
});

describe('rutas desconocidas', () => {
  it('devuelven 404 con el sobre de error público', async () => {
    const respuesta = await exports.default.fetch(`${base}/v1/no-existe`);
    expect(respuesta.status).toBe(404);
    const cuerpo = esquemaRespuestaError.parse(await respuesta.json());
    expect(cuerpo.error.codigo).toBe('SERVICIO_NO_ENCONTRADO');
  });
});
