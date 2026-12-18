import { env } from 'cloudflare:workers';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { crearApp } from '../src/aplicacion.js';
import type { Dependencias } from '../src/dependencias.js';
import { instantaneasKv } from '../src/almacenamiento/instantaneas-kv.js';
import { registroD1 } from '../src/seguridad/registro-d1.js';
import { activarServicio, crearAplicacion, guardarEfemerides, pedir } from './ayudantes.js';

const RUTA = '/v1/efemerides?dia=22&mes=7';

function appCon(cambios: Partial<Dependencias>) {
  return crearApp((e) => ({
    registro: registroD1(e.REGISTRO_D1),
    gobernador: e.CUOTAS_DO.getByName('central'),
    instantaneas: instantaneasKv(e.DATOS_KV),
    reloj: { ahora: () => new Date() },
    secretoClaves: e.SECRETO_CLAVES,
    limiteGlobalDiario: 5000,
    ...cambios,
  }));
}

beforeAll(async () => {
  await activarServicio('efemerides');
  await guardarEfemerides();
});
afterEach(() => vi.restoreAllMocks());

describe('T06: fail-closed', () => {
  it('D1 no disponible → 503 CONTROL_NO_DISPONIBLE y no se leen datos', async () => {
    const { clave } = await crearAplicacion();
    const leer = vi.fn();
    const app = appCon({
      registro: { autorizar: () => Promise.reject(new Error('D1 caído')), origenRegistrado: () => Promise.reject(new Error('D1 caído')) },
      instantaneas: { leer },
    });
    const r = await pedir(RUTA, { clave, aplicacion: app });
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ error: { codigo: 'CONTROL_NO_DISPONIBLE' } });
    expect(leer).not.toHaveBeenCalled();
  });

  it('gobernador no disponible → 503 y no se leen datos', async () => {
    const { clave } = await crearAplicacion();
    const leer = vi.fn();
    const app = appCon({ gobernador: { reservar: () => Promise.reject(new Error('DO caído')) }, instantaneas: { leer } });
    const r = await pedir(RUTA, { clave, aplicacion: app });
    expect(r.status).toBe(503);
    expect(leer).not.toHaveBeenCalled();
  });

  it('sin secreto de claves configurado → 503, nunca acceso libre', async () => {
    const { clave } = await crearAplicacion();
    const r = await pedir(RUTA, { clave, aplicacion: appCon({ secretoClaves: undefined }) });
    expect(r.status).toBe(503);
  });

  it('error interno → 500 sin traza', async () => {
    const { clave } = await crearAplicacion();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = appCon({ instantaneas: { leer: () => Promise.reject(new Error('detalle interno secreto')) } });
    const r = await pedir(RUTA, { clave, aplicacion: app });
    expect(r.status).toBe(500);
    expect(await r.text()).not.toContain('detalle interno');
  });
});

describe('T10: cero tráfico saliente', () => {
  it('ninguna petición pública (aciertos, fallos, errores) llama a fetch', async () => {
    const espia = vi.spyOn(globalThis, 'fetch');
    const { clave } = await crearAplicacion();
    for (const ruta of [RUTA, RUTA, '/v1/efemerides?dia=1&mes=1', '/v1/hora?zonas=Europe/Madrid', '/v1/hora?zonas=No/Existe', '/estado', '/openapi.json']) {
      await pedir(ruta, { clave });
    }
    await pedir(RUTA);
    expect(espia).not.toHaveBeenCalled();
  });
});

describe('frescura de instantáneas', () => {
  it('T08: caducada pero dentro de la antigüedad máxima → 200 desactualizado con advertencia', async () => {
    const { clave } = await crearAplicacion();
    await guardarEfemerides({ fechaCaducidad: '2026-01-01T00:00:00Z' });
    const cuerpo = await (await pedir(RUTA, { clave })).json<{ metadatos: { desactualizado: boolean; advertencias: string[] } }>();
    expect(cuerpo.metadatos.desactualizado).toBe(true);
    expect(cuerpo.metadatos.advertencias.join(' ')).toContain('vigencia');
    await guardarEfemerides();
  });

  it('T09: supera la antigüedad máxima → 503', async () => {
    const { clave } = await crearAplicacion();
    await guardarEfemerides({ fechaCaducidad: '2026-01-01T00:00:00Z', fechaLimite: '2026-01-02T00:00:00Z' });
    const r = await pedir(RUTA, { clave });
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ error: { codigo: 'DATOS_NO_DISPONIBLES' } });
    await guardarEfemerides();
  });

  it('instantánea corrupta → 503, nunca datos a medias', async () => {
    const { clave } = await crearAplicacion();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await guardarEfemerides({ datos: [{ anio: 'no-es-numero' }] });
    expect((await pedir(RUTA, { clave })).status).toBe(503);
    await guardarEfemerides();
  });

  it('sin instantánea para el día → 503', async () => {
    const { clave } = await crearAplicacion();
    expect((await pedir('/v1/efemerides?dia=1&mes=1', { clave })).status).toBe(503);
  });

  it('servicio pendiente o suspendido en D1 → 503 SERVICIO_SUSPENDIDO', async () => {
    const { clave } = await crearAplicacion();
    await activarServicio('efemerides', 'suspendido');
    const r = await pedir(RUTA, { clave });
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ error: { codigo: 'SERVICIO_SUSPENDIDO' } });
    await activarServicio('efemerides');
    expect(env.REGISTRO_D1).toBeDefined();
  });
});
