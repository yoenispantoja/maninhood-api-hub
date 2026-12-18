import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { crearApp } from '../src/aplicacion.js';
import { instantaneasKv } from '../src/almacenamiento/instantaneas-kv.js';
import { registroD1 } from '../src/seguridad/registro-d1.js';
import { ORIGEN_OK, crearAplicacion, pedir } from './ayudantes.js';

const RUTA = '/v1/hora?zonas=UTC';

describe('gobernador de cuotas', () => {
  it('T04: 15 peticiones concurrentes con cuota 10 → exactamente 10 admitidas', async () => {
    const { clave } = await crearAplicacion({ limiteDiario: 10 });
    const estados = await Promise.all(Array.from({ length: 15 }, () => pedir(RUTA, { clave }).then((r) => r.status)));
    expect(estados.filter((e) => e === 200)).toHaveLength(10);
    expect(estados.filter((e) => e === 429)).toHaveLength(5);
  });

  it('cuota agotada → 429 CUOTA_AGOTADA con Retry-After y cabeceras de cuota', async () => {
    const { clave } = await crearAplicacion({ limiteDiario: 1 });
    const primera = await pedir(RUTA, { clave });
    expect(primera.headers.get('X-Cuota-Limite')).toBe('1');
    expect(primera.headers.get('X-Cuota-Restante')).toBe('0');
    const r = await pedir(RUTA, { clave });
    expect(r.status).toBe(429);
    expect(await r.json()).toMatchObject({ error: { codigo: 'CUOTA_AGOTADA' } });
    expect(Number(r.headers.get('Retry-After'))).toBeGreaterThan(0);
  });

  it('límite por minuto → 429 LIMITE_TEMPORAL', async () => {
    const { clave } = await crearAplicacion({ limiteMinuto: 2 });
    await pedir(RUTA, { clave });
    await pedir(RUTA, { clave });
    const r = await pedir(RUTA, { clave });
    expect(r.status).toBe(429);
    expect(await r.json()).toMatchObject({ error: { codigo: 'LIMITE_TEMPORAL' } });
    expect(Number(r.headers.get('Retry-After'))).toBeLessThanOrEqual(60);
  });

  it('las claves públicas tienen subcuota propia dentro de la diaria', async () => {
    const { clave } = await crearAplicacion({ tipo: 'publica', origenes: [ORIGEN_OK], limitePublico: 1 });
    expect((await pedir(RUTA, { clave, origen: ORIGEN_OK })).status).toBe(200);
    const r = await pedir(RUTA, { clave, origen: ORIGEN_OK });
    expect(r.status).toBe(429);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe(ORIGEN_OK);
  });

  it('T05: límite global agotado → 429 LIMITE_GLOBAL sin fallback', async () => {
    const { clave } = await crearAplicacion();
    const sinCapacidad = crearApp((e) => ({
      registro: registroD1(e.REGISTRO_D1),
      gobernador: e.CUOTAS_DO.getByName('global-agotado'),
      instantaneas: instantaneasKv(e.DATOS_KV),
      reloj: { ahora: () => new Date() },
      secretoClaves: e.SECRETO_CLAVES,
      limiteGlobalDiario: 0,
    }));
    const r = await pedir(RUTA, { clave, aplicacion: sinCapacidad });
    expect(r.status).toBe(429);
    expect(await r.json()).toMatchObject({ error: { codigo: 'LIMITE_GLOBAL' } });
  });

  it('T12: 304 con ETag idéntico y clave válida, consumiendo cuota', async () => {
    const { clave, aplicacionId } = await crearAplicacion();
    const ruta = '/v1/efemerides?dia=22&mes=7';
    await env.REGISTRO_D1.prepare("UPDATE servicios SET estado = 'activo' WHERE id = 'efemerides'").run();
    await env.DATOS_KV.put('datos:1:efemerides:07-22', JSON.stringify((await import('../../../pruebas/fixtures/efemerides/fixture-07-22.json')).default));
    const etag = (await pedir(ruta, { clave })).headers.get('ETag') ?? '';
    const r = await pedir(ruta, { clave, cabeceras: { 'If-None-Match': etag } });
    expect(r.status).toBe(304);
    expect(await r.text()).toBe('');
    const consumo = await env.CUOTAS_DO.getByName('central').consumo(aplicacionId, new Date().toISOString().slice(0, 10));
    expect(consumo.unidades).toBe(2);
  });

  it('T14: dos aplicaciones, mismo contenido, cuotas independientes', async () => {
    const a = await crearAplicacion({ limiteDiario: 5 });
    const b = await crearAplicacion({ limiteDiario: 7 });
    const ruta = '/v1/efemerides?dia=22&mes=7';
    const [ra, rb] = [await pedir(ruta, { clave: a.clave }), await pedir(ruta, { clave: b.clave })];
    expect(await ra.text()).toBe(await rb.text());
    expect(ra.headers.get('ETag')).toBe(rb.headers.get('ETag'));
    expect(ra.headers.get('X-Cuota-Restante')).toBe('4');
    expect(rb.headers.get('X-Cuota-Restante')).toBe('6');
  });

  it('T23: el cambio de día UTC reinicia la cuota diaria', async () => {
    const gobernador = env.CUOTAS_DO.getByName('prueba-cambio-dia');
    const base = { aplicacionId: 'app-dia', unidades: 1, publica: false, limiteGlobal: 100, limiteDiario: 1, limitePorMinuto: 100, limitePublicoDiario: 1 };
    const antes = Date.parse('2028-02-28T23:59:59Z');
    expect((await gobernador.reservar({ ...base, ahoraMs: antes })).admitida).toBe(true);
    expect((await gobernador.reservar({ ...base, ahoraMs: antes + 500 })).admitida).toBe(false);
    const despues = await gobernador.reservar({ ...base, ahoraMs: Date.parse('2028-02-29T00:00:01Z') });
    expect(despues.admitida).toBe(true);
    expect(despues.reinicio).toBe(Date.parse('2028-03-01T00:00:00Z') / 1000);
  });
});
