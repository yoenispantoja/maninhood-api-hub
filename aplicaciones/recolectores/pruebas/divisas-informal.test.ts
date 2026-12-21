import { env } from 'cloudflare:workers';
import { esquemaInstantaneaDivisasCuba, esquemaInstantaneaDivisasInformal } from '@maninhood/contratos';
import { beforeEach, describe, expect, it } from 'vitest';
import pagina from '../../../pruebas/fixtures/divisas/cibercuba-cambio-moneda-2026-12-21.html';
import { colectorDivisasCuba } from '../src/colectores/divisas-cuba.js';
import { convertirCiberCuba } from '../src/colectores/divisas-informal.js';
import { ejecutarColector, type EntornoColectores } from '../src/colectores/ejecutor.js';

// 09:00 en La Habana (UTC−4): la página dice «Lunes, 21 Diciembre, 2026 - 04:00».
const AHORA = new Date('2026-12-21T13:00:00Z');
const entorno = (): EntornoColectores => ({ ...env, MODO: 'staging', RECOLECCION_HABILITADA: 'true', MAXIMO_LLAMADAS_DIA: '150', MAXIMO_ESCRITURAS_DIA: '250' });
const CLAVE = 'datos:1:divisas:informal-cuba';
const horas = (n: number) => new Date(AHORA.getTime() + n * 3_600_000);

describe('divisas informal-cuba: conversión de la página de CiberCuba (función pura)', () => {
  it('lee fecha, hora de Cuba y las tres tasas de la página real recortada', () => {
    const { datos, actualizadoEn } = convertirCiberCuba(pagina, AHORA);
    expect(datos).toEqual({ fecha: '2026-12-21', tasas: { USD: 968, EUR: 1011, MLC: 567 } });
    expect(actualizadoEn.toISOString()).toBe('2026-12-21T08:00:00.000Z');
  });

  it('acepta miles con punto y decimales con coma', () => {
    const html = pagina.replace('<strong>1011</strong>', '<strong>1.011,5</strong>').replace('<strong>968</strong>', '<strong>968,25</strong>');
    expect(convertirCiberCuba(html, AHORA).datos.tasas).toEqual({ USD: 968.25, EUR: 1011.5, MLC: 567 });
  });

  it.each([
    ['sin el bloque (la página cambió)', (h: string) => h.replace('text-center tasa', 'otra-clase'), 'estructura'],
    ['fecha ilegible', (h: string) => h.replace('21 Diciembre', '21 Brumario'), 'fecha'],
    ['fecha en el futuro', (h: string) => h.replace('21 Diciembre, 2026', '25 Diciembre, 2026'), 'futuro'],
    ['falta una moneda', (h: string) => h.replace('(<strong>MLC</strong>)', '(<strong>XXX</strong>)'), 'Faltan'],
    ['EUR/USD fuera de 0,7–1,6', (h: string) => h.replace('<strong>1011</strong>', '<strong>2000</strong>'), 'EUR/USD'],
    ['MLC/USD fuera de 0,25–1,5', (h: string) => h.replace('<strong>567</strong>', '<strong>50</strong>'), 'MLC/USD'],
    ['tasa no numérica', (h: string) => h.replace('<strong>968</strong>', '<strong>abc</strong>'), 'ilegible'],
    ['tasa por encima de 1e6', (h: string) => h.replace('<strong>968</strong>', '<strong>2000000</strong>'), 'rango'],
  ])('rechaza: %s', (_n, torcer, mensaje) => {
    expect(() => convertirCiberCuba(torcer(pagina), AHORA)).toThrow(mensaje);
  });
});

function ciberCuba(html: string = pagina, estado = 200) {
  const peticiones: URL[] = [];
  const fetchFalso: typeof fetch = async (entrada) => {
    const url = new URL(String(entrada instanceof Request ? entrada.url : entrada));
    peticiones.push(url);
    if (url.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /admin/', { headers: { 'Content-Type': 'text/plain' } });
    if (url.hostname !== 'www.cibercuba.com') return new Response('fuera', { status: 500 });
    return new Response(html, { status: estado, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  };
  return { fetch: fetchFalso, peticiones, esperar: async () => undefined };
}
const lecturas = (p: ReturnType<typeof ciberCuba>) => p.peticiones.filter((u) => u.pathname !== '/robots.txt');
const estadoFuente = (id: string, estado: string) => env.REGISTRO_D1.exec(`UPDATE fuentes_servicio SET estado = '${estado}', lecturas_json = '{}', robots = 'sin_comprobar', robots_comprobado_en = NULL WHERE id = '${id}'`);

beforeEach(async () => {
  await env.DATOS_KV.delete(CLAVE);
  await env.DATOS_KV.delete('datos:1:divisas:oficial-cuba');
  await env.REGISTRO_D1.exec('DELETE FROM ejecuciones; DELETE FROM ejecuciones_fuente; DELETE FROM incidencias;');
  await estadoFuente('bcc-api-tasas', 'pendiente');
  await estadoFuente('cibercuba-cambio-informal', 'aprobado');
});

describe('divisas informal-cuba: ejecutor → KV', () => {
  it('una lectura (más robots), una escritura, crédito y enlace a CiberCuba y fecha de la fuente', async () => {
    const p = ciberCuba();
    const r = await ejecutarColector(entorno(), colectorDivisasCuba, AHORA, p, { modo: 'ciclo' });
    expect(r).toMatchObject({ resultado: 'publicada', escrituras: 1, llamadas: 2 });
    expect(lecturas(p)).toHaveLength(1);
    const guardada = esquemaInstantaneaDivisasInformal.parse(await env.DATOS_KV.get(CLAVE, 'json'));
    expect(guardada.datos).toEqual({ fecha: '2026-12-21', tasas: { USD: 968, EUR: 1011, MLC: 567 } });
    expect(guardada.fechaActualizacion).toBe('2026-12-21T08:00:00.000Z');
    expect(guardada.fuentes[0]).toMatchObject({ atribucion: 'CiberCuba', enlace: 'https://www.cibercuba.com/tags/cambio-moneda' });
    expect(guardada.esFixture).toBe(false);
    expect(await env.DATOS_KV.get('datos:1:divisas:oficial-cuba')).toBeNull(); // el oficial no se toca
  });

  it('presupuesto: de 2 a 4 lecturas al día (nunca antes de 6 h) y sin escribir si nada cambió', async () => {
    await ejecutarColector(entorno(), colectorDivisasCuba, AHORA, ciberCuba(), { modo: 'manual' });
    const pronto = ciberCuba();
    expect(await ejecutarColector(entorno(), colectorDivisasCuba, horas(3), pronto, { modo: 'manual' })).toMatchObject({ resultado: 'sin_cambios', escrituras: 0 });
    expect(lecturas(pronto)).toHaveLength(0);
    const tarde = ciberCuba();
    const r = await ejecutarColector(entorno(), colectorDivisasCuba, horas(7), tarde, { modo: 'manual' });
    expect(lecturas(tarde)).toHaveLength(1);
    expect(r).toMatchObject({ resultado: 'sin_cambios', escrituras: 0 }); // misma página, misma versión
  });

  it('un cambio de tasa se publica con una escritura', async () => {
    await ejecutarColector(entorno(), colectorDivisasCuba, AHORA, ciberCuba(), { modo: 'manual' });
    const nueva = pagina.replace('<strong>968</strong>', '<strong>975</strong>').replace('04:00', '10:00');
    const r = await ejecutarColector(entorno(), colectorDivisasCuba, horas(7), ciberCuba(nueva), { modo: 'manual' });
    expect(r).toMatchObject({ resultado: 'publicada', escrituras: 1 });
    expect(esquemaInstantaneaDivisasInformal.parse(await env.DATOS_KV.get(CLAVE, 'json')).datos.tasas.USD).toBe(975);
  });

  it('si la página cambia de estructura o las cifras no son coherentes: se conserva el último válido y queda una incidencia', async () => {
    await ejecutarColector(entorno(), colectorDivisasCuba, AHORA, ciberCuba(), { modo: 'manual' });
    const antes = await env.DATOS_KV.get(CLAVE);
    for (const rota of [pagina.replace('text-center tasa', 'otra'), pagina.replace('<strong>1011</strong>', '<strong>9</strong>')]) {
      const r = await ejecutarColector(entorno(), colectorDivisasCuba, horas(7), ciberCuba(rota), { modo: 'manual' });
      expect(r.resultado).toBe('error');
    }
    expect(await env.DATOS_KV.get(CLAVE)).toBe(antes);
    const { results } = await env.REGISTRO_D1.prepare('SELECT descripcion FROM incidencias').all<{ descripcion: string }>();
    expect(results.length).toBeGreaterThan(0);
  });

  it('con la fuente rechazada o pausada no se lee nada', async () => {
    for (const estado of ['rechazado', 'pausado', 'pendiente']) {
      await estadoFuente('cibercuba-cambio-informal', estado);
      const p = ciberCuba();
      expect(await ejecutarColector(entorno(), colectorDivisasCuba, AHORA, p, { modo: 'manual' })).toMatchObject({ resultado: 'omitida', motivo: 'sin fuente aprobada' });
      expect(p.peticiones).toHaveLength(0);
    }
  });

  it('si el BCC falla, el informal se publica igual y se registra la incidencia (y al revés)', async () => {
    await estadoFuente('bcc-api-tasas', 'aprobado');
    const bccCaido = ciberCuba();
    const conBccCaido: typeof fetch = async (entrada, init) => {
      const url = new URL(String(entrada instanceof Request ? entrada.url : entrada));
      return url.hostname === 'api.bc.gob.cu' ? new Response('boom', { status: 500 }) : bccCaido.fetch(entrada, init);
    };
    const r = await ejecutarColector(entorno(), colectorDivisasCuba, AHORA, { fetch: conBccCaido, esperar: async () => undefined }, { modo: 'manual' });
    expect(r.resultado).toBe('publicada');
    expect(esquemaInstantaneaDivisasInformal.safeParse(await env.DATOS_KV.get(CLAVE, 'json')).success).toBe(true);
    expect(await env.DATOS_KV.get('datos:1:divisas:oficial-cuba')).toBeNull();
    const { results } = await env.REGISTRO_D1.prepare('SELECT descripcion FROM incidencias').all<{ descripcion: string }>();
    expect(results.map((i) => i.descripcion).join(' ')).toContain('oficial-cuba');

    // Con CiberCuba roto y el BCC aprobado, el oficial sigue (se comprueba que el informal no escribe).
    await env.DATOS_KV.delete(CLAVE);
    const roto = await ejecutarColector(entorno(), colectorDivisasCuba, horas(8), { fetch: async (e) => (new URL(String(e instanceof Request ? e.url : e)).hostname === 'www.cibercuba.com' ? new Response('x', { status: 500 }) : conBccCaido(e)), esperar: async () => undefined }, { modo: 'manual' });
    expect(roto.resultado).toBe('error'); // ambos caídos: nada que publicar
    expect(esquemaInstantaneaDivisasCuba.safeParse(await env.DATOS_KV.get('datos:1:divisas:oficial-cuba', 'json')).success).toBe(false);
  });
});
