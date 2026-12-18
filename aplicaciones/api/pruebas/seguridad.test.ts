import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';
import { ORIGEN_OK, activarServicio, crearAplicacion, guardarEfemerides, pedir } from './ayudantes.js';

beforeAll(async () => {
  await activarServicio('efemerides');
  await guardarEfemerides();
});

const RUTA = '/v1/efemerides?dia=22&mes=7';

describe('credenciales', () => {
  it('T01: sin clave → 401 aunque haya datos', async () => {
    const r = await pedir(RUTA);
    expect(r.status).toBe(401);
    expect(await r.json()).toMatchObject({ exito: false, error: { codigo: 'CLAVE_NO_VALIDA' } });
  });

  it('clave con formato correcto pero inexistente → 401', async () => {
    expect((await pedir(RUTA, { clave: `mhhub_live_${'A'.repeat(43)}` })).status).toBe(401);
  });

  it('T02: clave revocada → 401 inmediatamente (sin caché de autorización)', async () => {
    const { clave, claveId } = await crearAplicacion();
    expect((await pedir(RUTA, { clave })).status).toBe(200);
    await env.REGISTRO_D1.prepare("UPDATE claves_api SET estado = 'revocada' WHERE id = ?").bind(claveId).run();
    expect((await pedir(RUTA, { clave })).status).toBe(401);
  });

  it('clave caducada → 401', async () => {
    const { clave } = await crearAplicacion({ expiraEn: '2020-01-01T00:00:00Z' });
    expect((await pedir(RUTA, { clave })).status).toBe(401);
  });

  it('T03: servicio no incluido en la clave → 403 sin datos', async () => {
    const { clave } = await crearAplicacion({ servicios: ['hora'] });
    const r = await pedir(RUTA, { clave });
    expect(r.status).toBe(403);
    const cuerpo = await r.json<Record<string, unknown>>();
    expect(cuerpo).toMatchObject({ error: { codigo: 'SERVICIO_NO_AUTORIZADO' } });
    expect(cuerpo).not.toHaveProperty('datos');
  });

  it('T13: ETag válido sin clave → 401, nunca 304', async () => {
    const { clave } = await crearAplicacion();
    const etag = (await pedir(RUTA, { clave })).headers.get('ETag') ?? '';
    expect((await pedir(RUTA, { cabeceras: { 'If-None-Match': etag } })).status).toBe(401);
  });

  it('T25: D1 guarda solo el HMAC, nunca la clave', async () => {
    const { clave, claveId } = await crearAplicacion();
    const fila = await env.REGISTRO_D1.prepare('SELECT * FROM claves_api WHERE id = ?').bind(claveId).first();
    expect(JSON.stringify(fila)).not.toContain(clave);
    expect(fila?.['hash']).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('claves públicas y CORS', () => {
  it('origen permitido → 200 con CORS solo para ese origen', async () => {
    const { clave } = await crearAplicacion({ tipo: 'publica', origenes: [ORIGEN_OK] });
    const r = await pedir(RUTA, { clave, origen: ORIGEN_OK });
    expect(r.status).toBe(200);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe(ORIGEN_OK);
    expect(r.headers.get('Vary')).toContain('Origin');
  });

  it('T03: origen no registrado o ausente → 403 ORIGEN_NO_AUTORIZADO', async () => {
    const { clave } = await crearAplicacion({ tipo: 'publica', origenes: [ORIGEN_OK] });
    for (const origen of ['https://malicioso.example', undefined]) {
      const r = await pedir(RUTA, { clave, ...(origen && { origen }) });
      expect(r.status).toBe(403);
      expect(r.headers.get('Access-Control-Allow-Origin')).toBeNull();
    }
  });

  it('la clave privada nunca recibe CORS (no es para navegador)', async () => {
    const { clave } = await crearAplicacion();
    const r = await pedir(RUTA, { clave, origen: ORIGEN_OK });
    expect(r.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('preflight: solo orígenes registrados', async () => {
    await crearAplicacion({ tipo: 'publica', origenes: ['https://registrado.example'] });
    const ok = await pedir('/v1/hora', { metodo: 'OPTIONS', origen: 'https://registrado.example' });
    expect(ok.status).toBe(204);
    expect(ok.headers.get('Access-Control-Allow-Headers')).toContain('X-API-Key');
    const no = await pedir('/v1/hora', { metodo: 'OPTIONS', origen: 'https://otro.example' });
    expect(no.status).toBe(403);
    expect(no.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
});

describe('T30: instantáneas privadas', () => {
  it('no hay ruta que exponga claves internas de KV', async () => {
    const { clave } = await crearAplicacion();
    for (const ruta of ['/datos:1:efemerides:07-22', '/v1/datos:1:efemerides:07-22', '/v1/efemerides/07-22']) {
      const r = await pedir(ruta, { clave });
      expect(r.status).toBe(404);
      expect(await r.text()).not.toContain('Fixture');
    }
  });
});

describe('prefijo visible', () => {
  it('muestra solo tipo + 8 caracteres aunque el sufijo contenga «_»', async () => {
    const { prefijoVisible } = await import('../src/seguridad/claves.js');
    expect(prefijoVisible(`mhhub_live_ab_cd_ef${'x'.repeat(30)}`)).toBe('mhhub_live_ab_cd_ef');
    expect(prefijoVisible(`mhhub_pub_${'_'.repeat(32)}`)).toBe(`mhhub_pub_${'_'.repeat(8)}`);
  });
});
