import { describe, expect, it } from 'vitest';
import { esquemaRespuestaEstado, esquemaRespuestaError, generarOpenApi } from '@maninhood/contratos';
import { pedir } from './ayudantes.js';
import { sanearEstados } from '../src/rutas/catalogo.js';

describe('catálogo: «datos-de-prueba» solo en local', () => {
  const manifiesto = { version: 1 as const, generadoEn: '2026-12-21T00:00:00.000Z', servicios: [{ id: 'divisas', contrato: 'divisas', nombre: 'Divisas', dominio: 'Economía' as const, descripcion: 'x', filtros: [], widget: true, estado: 'datos-de-prueba' as const }] };
  it.each(['staging', 'produccion'])('en %s un servicio publicado nunca se anuncia con datos de prueba, aunque el manifiesto guardado lo diga', (modo) => {
    expect(sanearEstados(manifiesto, modo).servicios[0]?.estado).toBe('disponible');
  });
  it('en local se conserva (los fixtures solo existen allí)', () => {
    expect(sanearEstados(manifiesto, 'local').servicios[0]?.estado).toBe('datos-de-prueba');
  });
});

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
