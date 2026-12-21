import { env } from 'cloudflare:workers';
import { esquemaInstantaneaDivisasCuba, monedasBcc } from '@maninhood/contratos';
import { beforeEach, describe, expect, it } from 'vitest';
import bccUsd from '../../../pruebas/fixtures/divisas/bcc-historico-usd-2026-12-19.json';
import { colectorDivisasCuba, convertirBcc } from '../src/colectores/divisas-cuba.js';
import { ejecutarColector, type EntornoColectores } from '../src/colectores/ejecutor.js';
import { fixtureColector } from '../src/colectores/fixtures.js';

// 11:20 en La Habana (UTC−4): el día de Cuba es el 19.
const AHORA = new Date('2026-12-19T15:20:00Z');
const entorno = (): EntornoColectores => ({ ...env, MODO: 'staging', RECOLECCION_HABILITADA: 'true', MAXIMO_LLAMADAS_DIA: '150', MAXIMO_ESCRITURAS_DIA: '250' });
const CLAVE = 'datos:1:divisas:oficial-cuba';
const mas = (horas: number) => new Date(AHORA.getTime() + horas * 3_600_000);

describe('divisas oficial-cuba: conversión del BCC (función pura)', () => {
  it('la respuesta real capturada de USD da las tres tasas', () => {
    expect(convertirBcc(bccUsd, '2026-12-19')).toEqual({ oficial: 24, publica: 120, especial: 932 });
  });
  it('tasas nulas se omiten; sin ninguna, error', () => {
    expect(convertirBcc([{ fecha: '2026-12-19', tasaOficial: 24, tasaPublica: null }], '2026-12-19')).toEqual({ oficial: 24 });
    expect(() => convertirBcc([{ fecha: '2026-12-19', tasaOficial: null }], '2026-12-19')).toThrow('ninguna tasa');
  });
  it.each([
    ['arreglo vacío (aún sin publicar)', [], 'aún no publica'],
    ['fecha de otro día', [{ fecha: '2026-12-18', tasaOficial: 24 }], 'aún no publica'],
    ['tasa negativa', [{ fecha: '2026-12-19', tasaOficial: -1 }], 'formato'],
    ['tasa como texto', [{ fecha: '2026-12-19', tasaOficial: '24' }], 'formato'],
    ['no es un arreglo', { fecha: '2026-12-19' }, 'formato'],
    ['demasiadas filas', new Array(6).fill({ fecha: '2026-12-19', tasaOficial: 1 }), 'formato'],
  ])('rechaza: %s', (_n, cuerpo, mensaje) => {
    expect(() => convertirBcc(cuerpo, '2026-12-19')).toThrow(mensaje);
  });
});

/** fetch falso del BCC: sirve el fixture por moneda y cuenta peticiones. */
function bcc(opciones: { fallar?: Set<string>; vacio?: boolean } = {}) {
  const peticiones: { url: URL; cabeceras: Headers }[] = [];
  const fetchFalso: typeof fetch = async (entrada, init) => {
    const url = new URL(String(entrada instanceof Request ? entrada.url : entrada));
    const cabeceras = new Headers(init?.headers);
    peticiones.push({ url, cabeceras });
    if (url.pathname === '/robots.txt') return new Response('Not found', { status: 404 });
    const moneda = url.searchParams.get('codigoMoneda') ?? '';
    if (opciones.fallar?.has(moneda)) return new Response('boom', { status: 500 });
    if (opciones.vacio) return new Response('[]', { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
    const cuerpo = fixtureColector(new URL(`https://fixtures.maninhood.test/divisas/bcc/historico?fechaInicio=${url.searchParams.get('fechaInicio')}&codigoMoneda=${moneda}`), AHORA);
    return new Response(await cuerpo?.text(), { headers: { 'Content-Type': 'application/json; charset=utf-8', ETag: 'W/"x"', 'Last-Modified': 'Sat, 19 Dec 2026 00:00:00 GMT' } });
  };
  return { fetch: fetchFalso, peticiones, esperar: async () => undefined };
}
const lecturas = (p: ReturnType<typeof bcc>) => p.peticiones.filter((q) => q.url.pathname !== '/robots.txt');
const aprobar = () => env.REGISTRO_D1.exec("UPDATE fuentes_servicio SET estado = 'aprobado', lecturas_json = '{}', robots = 'sin_comprobar', robots_comprobado_en = NULL WHERE id = 'bcc-api-tasas'");

beforeEach(async () => {
  await env.DATOS_KV.delete(CLAVE);
  await env.REGISTRO_D1.exec("DELETE FROM ejecuciones; DELETE FROM ejecuciones_fuente; DELETE FROM incidencias; UPDATE fuentes_servicio SET estado = 'pendiente', es_ejemplo = 0, lecturas_json = '{}', robots = 'sin_comprobar', robots_comprobado_en = NULL WHERE id IN ('bcc-api-tasas', 'cibercuba-cambio-informal')");
});

describe('divisas oficial-cuba: ejecutor → KV', () => {
  it('la fuente pendiente nunca publica', async () => {
    const p = bcc();
    expect(await ejecutarColector(entorno(), colectorDivisasCuba, AHORA, p, { modo: 'ciclo' })).toMatchObject({ resultado: 'omitida', motivo: 'sin fuente aprobada' });
    expect(p.peticiones).toHaveLength(0);
  });

  it('aprobada: 13 lecturas (una por moneda, un día), una escritura, crédito al BCC y sin lectura condicional', async () => {
    await aprobar();
    const p = bcc();
    const r = await ejecutarColector(entorno(), colectorDivisasCuba, AHORA, p, { modo: 'ciclo' });
    expect(r).toMatchObject({ resultado: 'publicada', escrituras: 1, llamadas: 14 }); // 13 + robots
    expect(lecturas(p).map((q) => q.url.searchParams.get('codigoMoneda'))).toEqual([...monedasBcc]);
    expect(lecturas(p).every((q) => q.url.searchParams.get('fechaInicio') === '2026-12-19' && q.url.searchParams.get('fechaFin') === '2026-12-19')).toBe(true);
    expect(lecturas(p).every((q) => !q.cabeceras.has('If-None-Match') && !q.cabeceras.has('If-Modified-Since'))).toBe(true);
    const guardada = esquemaInstantaneaDivisasCuba.parse(await env.DATOS_KV.get(CLAVE, 'json'));
    expect(guardada.datos.fecha).toBe('2026-12-19');
    expect(guardada.datos.tasas.USD).toEqual({ oficial: 24, publica: 120, especial: 932 });
    expect(Object.keys(guardada.datos.tasas)).toHaveLength(13);
    expect(guardada.esFixture).toBe(false);
    expect(guardada.fuentes[0]?.atribucion).toBe('Banco Central de Cuba');
    expect(guardada.fechaActualizacion).toBe('2026-12-19T04:00:00.000Z'); // 00:00 de Cuba
    expect(guardada.fechaCaducidad).toBe('2026-12-20T16:00:00.000Z'); // +36 h
  });

  it('una segunda pasada el mismo día no hace peticiones ni escribe', async () => {
    await aprobar();
    await ejecutarColector(entorno(), colectorDivisasCuba, AHORA, bcc(), { modo: 'manual' });
    const p = bcc();
    const r = await ejecutarColector(entorno(), colectorDivisasCuba, mas(6), p, { modo: 'manual' });
    expect(r).toMatchObject({ resultado: 'sin_cambios', escrituras: 0 });
    expect(lecturas(p)).toHaveLength(0);
  });

  it('si el BCC aún no publica hoy: una sola llamada, error y nada escrito', async () => {
    await aprobar();
    const p = bcc({ vacio: true });
    const r = await ejecutarColector(entorno(), colectorDivisasCuba, AHORA, p, { modo: 'manual' });
    expect(r.resultado).toBe('error');
    expect(r.motivo).toContain('aún no publica');
    expect(lecturas(p)).toHaveLength(1);
    expect(await env.DATOS_KV.get(CLAVE)).toBeNull();
  });

  it('una moneda caída queda fuera (sin rellenar con otro día) y se completa en la pasada siguiente', async () => {
    await aprobar();
    const r = await ejecutarColector(entorno(), colectorDivisasCuba, AHORA, bcc({ fallar: new Set(['CHF']) }), { modo: 'manual' });
    expect(r.resultado).toBe('publicada');
    expect(r.avisos.join(' ')).toContain('CHF');
    expect(Object.keys(esquemaInstantaneaDivisasCuba.parse(await env.DATOS_KV.get(CLAVE, 'json')).datos.tasas)).toHaveLength(12);
    const p = bcc();
    await ejecutarColector(entorno(), colectorDivisasCuba, mas(6), p, { modo: 'manual' });
    expect(lecturas(p).map((q) => q.url.searchParams.get('codigoMoneda'))).toEqual(['CHF']);
    expect(Object.keys(esquemaInstantaneaDivisasCuba.parse(await env.DATOS_KV.get(CLAVE, 'json')).datos.tasas)).toHaveLength(13);
  });

  it('prueba en seco: lee aunque esté pendiente y no escribe KV', async () => {
    const r = await ejecutarColector(entorno(), colectorDivisasCuba, AHORA, bcc(), { modo: 'prueba' });
    expect(r.instantaneas[0]).toMatchObject({ segmento: 'oficial-cuba', cambiaria: true });
    expect(await env.DATOS_KV.get(CLAVE)).toBeNull();
  });
});
