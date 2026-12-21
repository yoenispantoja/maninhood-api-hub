import { env } from 'cloudflare:workers';
import { ciudadesTiempo, esquemaInstantaneaTiempo } from '@maninhood/contratos';
import { beforeEach, describe, expect, it } from 'vitest';
import metEjemplo from '../../../pruebas/fixtures/tiempo/met-compact-ejemplo.json';
import { ejecutarColector, ejecutarColectores, type EntornoColectores } from '../src/colectores/ejecutor.js';
import { fixtureColector } from '../src/colectores/fixtures.js';
import { colectorTiempo, convertirMet, describirSimbolos } from '../src/colectores/tiempo.js';

// El fixture arranca a las 15:00Z; la hora «ahora» cae dentro de esa hora.
const AHORA = new Date('2026-12-19T15:20:00Z');
const habana = ciudadesTiempo[0];
const clon = () => structuredClone(metEjemplo) as typeof metEjemplo;
const entorno = (): EntornoColectores => ({ ...env, MODO: 'staging', RECOLECCION_HABILITADA: 'true', MAXIMO_LLAMADAS_DIA: '400', MAXIMO_ESCRITURAS_DIA: '250' });

describe('tiempo: conversión de MET (función pura)', () => {
  it('camino feliz: dos ventanas de 24 puntos, mínima/máxima enteras, lluvia y descripción en español', () => {
    const ciudad = convertirMet(clon(), habana, AHORA);
    expect(ciudad.ciudadId).toBe('la-habana-cu');
    expect(ciudad.actualizadoEn).toBe('2026-12-19T14:30:00.000Z');
    expect(ciudad.dias).toHaveLength(2);
    const [d1, d2] = ciudad.dias;
    expect(d1?.desde).toBe('2026-12-19T15:00:00.000Z');
    expect(d1?.hasta).toBe('2026-12-20T15:00:00.000Z');
    expect(d2?.desde).toBe('2026-12-20T15:00:00.000Z');
    expect(d1?.horas).toHaveLength(24);
    expect(Number.isInteger(d1?.minima)).toBe(true);
    expect(d1?.minima).toBeLessThanOrEqual(d1?.maxima ?? -99);
    // Hay horas con lightrain: la lluvia gana al cielo dominante.
    expect(d1?.descripcion).toBe('Lluvia por momentos');
    expect(d1?.simbolo).toBe('lightrain');
    expect(d1?.lluviaMm).toBeGreaterThan(0);
  });

  it('precedencia de símbolos: tormenta > aguanieve > nieve > lluvia > modal', () => {
    expect(describirSimbolos(['rain', 'thunder', 'clearsky']).descripcion).toBe('Posibles tormentas');
    expect(describirSimbolos(['rain', 'sleet']).descripcion).toBe('Aguanieve');
    expect(describirSimbolos(['snow', 'rain']).descripcion).toBe('Nieve');
    expect(describirSimbolos(['lightrainshowers', 'cloudy']).descripcion).toBe('Lluvia por momentos');
    expect(describirSimbolos(['cloudy', 'cloudy', 'fair'])).toEqual({ descripcion: 'Nuboso', simbolo: 'cloudy' });
    expect(describirSimbolos(['fog']).descripcion).toBe('Niebla');
    expect(() => describirSimbolos(['marciano'])).toThrow('desconocido');
  });

  it.each([
    ['unidades en Fahrenheit', (d: ReturnType<typeof clon>) => void (d.properties.meta.units.air_temperature = 'fahrenheit'), 'Unidades'],
    ['modelo de hace más de 36 h', (d: ReturnType<typeof clon>) => void (d.properties.meta.updated_at = '2026-12-17T10:00:00Z'), 'no está actualizado'],
    ['modelo del futuro', (d: ReturnType<typeof clon>) => void (d.properties.meta.updated_at = '2026-12-19T16:00:00Z'), 'no está actualizado'],
    ['coordenadas de otra ciudad', (d: ReturnType<typeof clon>) => void (d.geometry.coordinates = [-3.7, 40.4, 0]), 'no corresponde'],
    ['falta una hora de la primera ventana', (d: ReturnType<typeof clon>) => void d.properties.timeseries.splice(5, 1), 'incompleta'],
    ['temperatura imposible', (d: ReturnType<typeof clon>) => void ((d.properties.timeseries[3] as { data: { instant: { details: { air_temperature: number } } } }).data.instant.details.air_temperature = 90), 'incompleta'],
    ['símbolo con caracteres raros', (d: ReturnType<typeof clon>) => void ((d.properties.timeseries[2] as { data: { next_1_hours: { summary: { symbol_code: string } } } }).data.next_1_hours.summary.symbol_code = 'rain<script>'), 'incompleta'],
    ['sin series', (d: ReturnType<typeof clon>) => void (d.properties.timeseries.length = 0), 'formato'],
  ])('rechaza: %s', (_n, mutar, mensaje) => {
    const datos = clon();
    mutar(datos);
    expect(() => convertirMet(datos, habana, AHORA)).toThrow(mensaje);
  });

  it('si la segunda ventana está incompleta se publica solo la primera', () => {
    const datos = clon();
    datos.properties.timeseries.length = 30;
    expect(convertirMet(datos, habana, AHORA).dias).toHaveLength(1);
  });

  it('un símbolo desconocido y sin lluvia rechaza la ciudad', () => {
    const datos = clon();
    for (const e of datos.properties.timeseries) if (e.data.next_1_hours) e.data.next_1_hours.summary.symbol_code = 'marciano';
    expect(() => convertirMet(datos, habana, AHORA)).toThrow('desconocido');
  });
});

/** fetch falso del proveedor: cuenta peticiones y permite fallos y 304. */
function proveedor(opciones: { fallar?: Set<string>; conservar?: boolean } = {}) {
  const peticiones: { url: URL; cabeceras: Headers }[] = [];
  const fetchFalso: typeof fetch = async (entrada, init) => {
    const url = new URL(String(entrada instanceof Request ? entrada.url : entrada));
    const cabeceras = new Headers(init?.headers);
    peticiones.push({ url, cabeceras });
    if (url.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /privado\n', { headers: { 'Content-Type': 'text/plain' } });
    const lat = Number(url.searchParams.get('lat'));
    const ciudad = ciudadesTiempo.find((c) => Math.abs(c.latitud - lat) < 0.01);
    if (!ciudad || opciones.fallar?.has(ciudad.id)) return new Response('boom', { status: 500 });
    if (opciones.conservar && cabeceras.get('If-Modified-Since')) return new Response(null, { status: 304, headers: { Expires: new Date(AHORA.getTime() + 3_600_000).toUTCString() } });
    const cuerpo = fixtureColector(new URL(`https://fixtures.maninhood.test/tiempo/compact?lat=${ciudad.latitud}&lon=${ciudad.longitud}`), AHORA);
    return new Response(await cuerpo?.text(), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Last-Modified': 'Sat, 19 Dec 2026 14:30:00 GMT', Expires: new Date(AHORA.getTime() + 3_600_000).toUTCString() } });
  };
  return { fetch: fetchFalso, peticiones, esperar: async () => undefined };
}

const aprobar = () => env.REGISTRO_D1.prepare("UPDATE fuentes_servicio SET estado = 'aprobado', lecturas_json = '{}', robots = 'sin_comprobar', robots_comprobado_en = NULL WHERE id = 'met-no-locationforecast'").run();
const instantanea = async () => env.DATOS_KV.get('datos:1:tiempo:ciudades', 'json');

beforeEach(async () => {
  await env.DATOS_KV.delete('datos:1:tiempo:ciudades');
  await env.REGISTRO_D1.exec("DELETE FROM ejecuciones; DELETE FROM ejecuciones_fuente; DELETE FROM incidencias; UPDATE fuentes_servicio SET estado = 'pendiente', lecturas_json = '{}', robots = 'sin_comprobar', robots_comprobado_en = NULL");
});

describe('tiempo: ejecutor → KV', () => {
  it('fuente pendiente nunca publica en ciclo (licencia no aprobada)', async () => {
    const p = proveedor();
    const r = await ejecutarColector(entorno(), colectorTiempo, AHORA, p, { modo: 'ciclo' });
    expect(r).toMatchObject({ resultado: 'omitida', motivo: 'sin fuente aprobada' });
    expect(p.peticiones).toHaveLength(0);
    expect(await instantanea()).toBeNull();
  });

  it('aprobada: la primera ejecución lee robots + 8 ciudades (tope por ejecución), publica una instantánea válida y marca la fuente', async () => {
    await aprobar();
    const p = proveedor();
    const r = await ejecutarColector(entorno(), colectorTiempo, AHORA, p, { modo: 'ciclo' });
    expect(r).toMatchObject({ resultado: 'publicada', llamadas: 9, escrituras: 1 });
    expect(p.peticiones.every((q) => q.cabeceras.get('User-Agent')?.startsWith('ManinHoodApiHub/'))).toBe(true);
    const guardada = esquemaInstantaneaTiempo.parse(await instantanea());
    expect(guardada.datos.ciudades.map((c) => c.ciudadId)).toEqual(['la-habana-cu', 'pinar-del-rio-cu', 'artemisa-cu', 'san-jose-de-las-lajas-cu', 'matanzas-cu', 'cienfuegos-cu', 'santa-clara-cu', 'sancti-spiritus-cu']);
    expect(guardada.esFixture).toBe(false);
    expect(guardada.fuentes[0]?.atribucion).toContain('CC BY 4.0');
    expect(guardada.fechaCaducidad).toBe('2026-12-20T02:50:00.000Z'); // modelo 14:50 + 12 h
    expect(guardada.fechaLimite).toBe('2026-12-21T02:50:00.000Z'); // + 36 h
  });

  it('reparte las 22 ciudades en tandas de 8 (9, 8 y 6 llamadas: robots solo la primera vez) y luego no hace nada hasta las 12 h', async () => {
    await aprobar();
    const llamadas: number[] = [];
    for (const minutos of [0, 60, 120]) {
      const r = await ejecutarColector(entorno(), colectorTiempo, new Date(AHORA.getTime() + minutos * 60_000), proveedor(), { modo: 'manual' });
      llamadas.push(r.llamadas);
    }
    expect(llamadas).toEqual([9, 8, 6]);
    expect(esquemaInstantaneaTiempo.parse(await instantanea()).datos.ciudades).toHaveLength(22);
    // Con todas leídas, ninguna toca hasta pasadas 12 h: ni red ni escritura.
    const p = proveedor();
    const r = await ejecutarColector(entorno(), colectorTiempo, new Date(AHORA.getTime() + 6 * 3_600_000), p, { modo: 'manual' });
    expect(r).toMatchObject({ resultado: 'sin_cambios', escrituras: 0, llamadas: 0 });
    expect(p.peticiones).toHaveLength(0);
  });

  /** Lee las 22 ciudades en tres tandas y devuelve el instante de la última. */
  async function leerTodas() {
    await aprobar();
    for (const minutos of [0, 60, 120]) await ejecutarColector(entorno(), colectorTiempo, new Date(AHORA.getTime() + minutos * 60_000), proveedor(), { modo: 'manual' });
  }
  const A_LAS_13_H = new Date(AHORA.getTime() + 13 * 3_600_000);

  it('pasadas 12 h envía If-Modified-Since (8 ciudades por ejecución) y un 304 no reescribe KV', async () => {
    await leerTodas();
    const p = proveedor({ conservar: true });
    const r = await ejecutarColector(entorno(), colectorTiempo, A_LAS_13_H, p, { modo: 'manual' });
    const lecturas = p.peticiones.filter((q) => q.url.pathname !== '/robots.txt');
    expect(lecturas).toHaveLength(8);
    expect(lecturas.every((q) => q.cabeceras.get('If-Modified-Since') === 'Sat, 19 Dec 2026 14:30:00 GMT')).toBe(true);
    expect(r).toMatchObject({ resultado: 'sin_cambios', escrituras: 0 });
  });

  it('una ciudad caída conserva su pronóstico anterior, las demás se actualizan y no se reintenta hasta pasadas 3 h', async () => {
    await leerTodas();
    const antes = esquemaInstantaneaTiempo.parse(await instantanea());
    const r = await ejecutarColector(entorno(), colectorTiempo, A_LAS_13_H, proveedor({ fallar: new Set(['la-habana-cu']) }), { modo: 'manual' });
    expect(r.resultado).toBe('publicada');
    expect(r.avisos.join(' ')).toContain('La Habana');
    const despues = esquemaInstantaneaTiempo.parse(await instantanea());
    expect(despues.datos.ciudades).toHaveLength(22);
    expect(despues.datos.ciudades.find((c) => c.ciudadId === 'la-habana-cu')).toEqual(antes.datos.ciudades.find((c) => c.ciudadId === 'la-habana-cu'));
    // Tanda siguiente (14 ciudades pendientes): la caída no vuelve a pedirse; solo se piden las demás.
    const p = proveedor();
    await ejecutarColector(entorno(), colectorTiempo, new Date(A_LAS_13_H.getTime() + 3_600_000), p, { modo: 'manual' });
    expect(p.peticiones.some((q) => Math.abs(Number(q.url.searchParams.get('lat')) - 23.1136) < 0.01)).toBe(false);
  });

  it('todas las ciudades de la tanda caídas → error, incidencia y la instantánea anterior intacta', async () => {
    await leerTodas();
    const antes = await env.DATOS_KV.get('datos:1:tiempo:ciudades');
    const todas = new Set(ciudadesTiempo.map((c) => c.id));
    const r = await ejecutarColector(entorno(), colectorTiempo, A_LAS_13_H, proveedor({ fallar: todas }), { modo: 'manual' });
    expect(r.resultado).toBe('error');
    expect(await env.DATOS_KV.get('datos:1:tiempo:ciudades')).toBe(antes);
    const incidencias = await env.REGISTRO_D1.prepare("SELECT COUNT(*) AS n FROM incidencias WHERE servicio_id = 'tiempo'").first<{ n: number }>();
    expect(incidencias?.n).toBe(1);
  });

  it('robots.txt que prohíbe la ruta bloquea la lectura', async () => {
    await aprobar();
    const p = proveedor();
    const bloqueante: typeof fetch = async (e, i) => (new URL(String(e)).pathname === '/robots.txt' ? new Response('User-agent: *\nDisallow: /weatherapi/\n', { headers: { 'Content-Type': 'text/plain' } }) : p.fetch(e, i));
    const r = await ejecutarColector(entorno(), colectorTiempo, AHORA, { fetch: bloqueante, esperar: async () => undefined }, { modo: 'manual' });
    expect(r.resultado).toBe('error');
    expect(r.fuentes[0]?.resultado).toBe('bloqueada_robots');
    expect(await instantanea()).toBeNull();
  });

  it('prueba en seco: lee aunque esté pendiente, no escribe KV ni deja Expires', async () => {
    const p = proveedor();
    const r = await ejecutarColector(entorno(), colectorTiempo, AHORA, p, { modo: 'prueba' });
    expect(r.resultado).toBe('sin_cambios');
    expect(r.instantaneas[0]).toMatchObject({ segmento: 'ciudades', cambiaria: true });
    expect(r.muestra).toBeDefined();
    expect(await instantanea()).toBeNull();
    const fila = await env.REGISTRO_D1.prepare("SELECT lecturas_json, robots FROM fuentes_servicio WHERE id = 'met-no-locationforecast'").first<{ lecturas_json: string; robots: string }>();
    expect(fila).toEqual({ lecturas_json: '{}', robots: 'permitido' });
  });

  it('la fuente de ejemplo solo vale en local', async () => {
    await env.REGISTRO_D1.exec("UPDATE fuentes_servicio SET estado = 'aprobado', es_ejemplo = 1 WHERE id = 'met-no-locationforecast'");
    expect((await ejecutarColector(entorno(), colectorTiempo, AHORA, proveedor(), { modo: 'manual' })).motivo).toBe('sin fuente aprobada');
    await env.REGISTRO_D1.exec("UPDATE fuentes_servicio SET es_ejemplo = 0");
  });

  it('el planificador ejecuta como mucho un colector por disparo', async () => {
    await aprobar();
    const hechos = await ejecutarColectores(entorno(), [colectorTiempo], AHORA, proveedor(), 1);
    expect(hechos.map((h) => h.resultado)).toEqual(['publicada']);
    const otra = await ejecutarColectores(entorno(), [colectorTiempo], new Date(AHORA.getTime() + 60_000), proveedor(), 1);
    expect(otra[0]).toMatchObject({ resultado: 'omitida', motivo: 'no le toca' });
  });
});
