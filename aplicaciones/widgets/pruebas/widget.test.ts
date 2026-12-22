import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { reiniciarCliente } from '../src/nucleo/cliente.js';
import '../src/index.js';

const CLAVE = `mhhub_pub_${'a'.repeat(32)}`;
let visibles: ((visible: boolean) => void)[] = [];

// jsdom no implementa IntersectionObserver: uno controlable desde la prueba.
beforeAll(() => {
  globalThis.IntersectionObserver = class {
    constructor(private readonly cb: IntersectionObserverCallback) {
      visibles.push((v) => this.cb([{ isIntersecting: v } as IntersectionObserverEntry], this as unknown as IntersectionObserver));
    }
    observe() {}
    disconnect() {}
  } as unknown as typeof IntersectionObserver;
});

function respuestaJson(cuerpo: unknown, estado = 200, cabeceras: Record<string, string> = {}) {
  return new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json', ETag: '"v1"', ...cabeceras } });
}
const okHora = () =>
  respuestaJson({
    exito: true,
    datos: [{ zona: 'Europe/Madrid', desplazamientoUtc: '+01:00' }],
    metadatos: { fuentes: [{ nombre: 'ManinHood (cálculo local)', enlace: 'https://www.iana.org/time-zones', atribucion: '' }], fechaActualizacion: new Date().toISOString(), fechaCaducidad: new Date(Date.now() + 3600_000).toISOString(), desactualizado: false },
  });

function montar(atributos: Record<string, string>): HTMLElement {
  const el = document.createElement('mh-hub-widget');
  for (const [k, v] of Object.entries(atributos)) el.setAttribute(k, v);
  document.body.append(el);
  return el;
}
const texto = (el: HTMLElement) => el.shadowRoot?.textContent ?? '';
const mostrarTodos = () => visibles.forEach((v) => v(true));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'Date'] });
  reiniciarCliente();
  visibles = [];
});
afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('<mh-hub-widget>', () => {
  it('acepta los atributos puestos después de insertarlo (Angular, React) y se rehace una sola vez', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => okHora());
    const el = montar({});
    expect(texto(el)).toContain('Tipo de widget no admitido.');
    for (const [k, v] of Object.entries({ tipo: 'hora', 'clave-publica': CLAVE, zonas: 'Europe/Madrid' })) el.setAttribute(k, v);
    await Promise.resolve();
    expect(texto(el)).toContain('Cargando…');
    expect(visibles).toHaveLength(1);
    mostrarTodos();
    await vi.advanceTimersByTimeAsync(10);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(texto(el)).toContain('Madrid');
  });

  it('no consulta hasta que es visible y envía la clave en cabecera, nunca en la URL', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => okHora());
    const el = montar({ tipo: 'hora', 'clave-publica': CLAVE, zonas: 'Europe/Madrid' });
    await vi.advanceTimersByTimeAsync(100);
    expect(fetch).not.toHaveBeenCalled();
    mostrarTodos();
    await vi.advanceTimersByTimeAsync(10);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(String(url)).toBe('http://api.prueba/v1/hora?zonas=Europe%2FMadrid');
    expect(String(url)).not.toContain('mhhub_');
    expect((init?.headers as Record<string, string>)['X-API-Key']).toBe(CLAVE);
    expect(texto(el)).toContain('Europe/Madrid'.replace('_', ' '));
    // Un solo enlace discreto a la página de fuentes, sin la lista completa.
    expect(el.shadowRoot?.querySelector('footer')?.textContent).toBe('Fuentes');
    expect(el.shadowRoot?.querySelector('footer a')?.getAttribute('href')).toBe('https://maninhood-api-hub.pages.dev/fuentes#hora');
  });

  it('dos widgets idénticos comparten una sola petición', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => okHora());
    montar({ tipo: 'hora', 'clave-publica': CLAVE });
    montar({ tipo: 'hora', 'clave-publica': CLAVE });
    mostrarTodos();
    await vi.advanceTimersByTimeAsync(10);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('T19: clave privada en el HTML → se rechaza sin hacer ninguna petición', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const el = montar({ tipo: 'hora', 'clave-publica': `mhhub_live_${'a'.repeat(43)}` });
    mostrarTodos();
    await vi.advanceTimersByTimeAsync(10);
    expect(fetch).not.toHaveBeenCalled();
    expect(texto(el)).toContain('Nunca uses una clave privada');
  });

  it('T19: 403 → se detiene, no muestra datos y no reintenta', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => respuestaJson({ error: { codigo: 'ORIGEN_NO_AUTORIZADO' } }, 403));
    const el = montar({ tipo: 'hora', 'clave-publica': CLAVE });
    mostrarTodos();
    await vi.advanceTimersByTimeAsync(10);
    await vi.advanceTimersByTimeAsync(24 * 3600_000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(texto(el)).toContain('no está autorizado');
  });

  it('T19: 429 → espera lo indicado por Retry-After, sin bucle', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => respuestaJson({ error: { codigo: 'CUOTA_AGOTADA' } }, 429, { 'Retry-After': '7200' }));
    montar({ tipo: 'divisas', 'clave-publica': CLAVE });
    mostrarTodos();
    await vi.advanceTimersByTimeAsync(10);
    await vi.advanceTimersByTimeAsync(7100_000);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(200_000);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('T18: oculto, fuera del viewport o retirado → sin temporizadores ni peticiones', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => okHora());
    const el = montar({ tipo: 'hora', 'clave-publica': CLAVE });
    mostrarTodos();
    await vi.advanceTimersByTimeAsync(10);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    visibles.forEach((v) => v(false));
    expect(vi.getTimerCount()).toBe(0);
    mostrarTodos();
    el.remove();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(48 * 3600_000);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('T17: texto con HTML se muestra como texto y enlaces no https se descartan', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      respuestaJson({
        datos: [{ anio: 2000, titulo: '<img src=x onerror="alert(1)">' }],
        metadatos: { fuentes: [{ nombre: 'X', enlace: 'javascript:alert(1)', atribucion: '' }], fechaActualizacion: '', fechaCaducidad: new Date(Date.now() + 1e6).toISOString(), desactualizado: false },
      }),
    );
    const el = montar({ tipo: 'efemerides', 'clave-publica': CLAVE });
    mostrarTodos();
    await vi.advanceTimersByTimeAsync(10);
    expect(el.shadowRoot?.querySelector('img')).toBeNull();
    expect(texto(el)).toContain('<img src=x');
    expect(el.shadowRoot?.querySelector('a[href^="javascript"]')).toBeNull();
  });

  it('las efemérides son una línea por elemento, «AÑO — texto», enlazada si hay artículo', async () => {
    const datos = [
      { anio: 1887, titulo: 'Persona Ficticia', descripcion: 'Nace Persona Ficticia, matemático de pruebas.', enlace: 'https://es.wikipedia.org/wiki/Persona' },
      { anio: 1902, titulo: 'Hecho', descripcion: 'Hecho sin artículo.' },
    ];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => respuestaJson({ datos, metadatos: { fuentes: [], fechaActualizacion: '', fechaCaducidad: new Date(Date.now() + 1e6).toISOString(), desactualizado: true } }));
    const el = montar({ tipo: 'efemerides', 'clave-publica': CLAVE });
    mostrarTodos();
    await vi.advanceTimersByTimeAsync(10);
    const [primera, segunda] = el.shadowRoot?.querySelectorAll('li') ?? [];
    expect(primera?.textContent).toBe('1887 — Nace Persona Ficticia, matemático de pruebas.');
    expect(primera?.querySelector('a')?.href).toBe('https://es.wikipedia.org/wiki/Persona');
    expect(primera?.querySelector('p')).toBeNull();
    expect(segunda?.textContent).toBe('1902 — Hecho sin artículo.');
    expect(segunda?.querySelector('a')).toBeNull();
    expect(el.shadowRoot?.querySelector('.aviso')?.textContent).toBe('Datos pendientes de actualizar.');
  });

  it.each([
    [{}, 'dia=21&mes=12&cantidad=5'],
    [{ distribucion: 'compacto' }, 'dia=21&mes=12&cantidad=5'],
    [{ distribucion: 'cintillo' }, 'dia=21&mes=12&cantidad=3'],
    [{ 'tipo-efemeride': 'cuba', cantidad: '8' }, 'dia=21&mes=12&cantidad=8&tipo=cuba'],
    [{ 'tipo-efemeride': 'inventada' }, 'dia=21&mes=12&cantidad=5'],
  ])('efemérides %o pide %s', async (atributos, consulta) => {
    vi.setSystemTime(new Date(2026, 11, 21, 12));
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => okHora());
    montar({ tipo: 'efemerides', 'clave-publica': CLAVE, ...atributos });
    mostrarTodos();
    await vi.advanceTimersByTimeAsync(10);
    const url = new URL(String(fetch.mock.calls[0]?.[0]));
    expect([...url.searchParams].sort()).toEqual([...new URLSearchParams(consulta)].sort());
  });

  it('valores de estilo fuera de la lista permitida se ignoran', () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => okHora());
    const el = montar({ tipo: 'hora', 'clave-publica': CLAVE, color: 'red;background:url(x)', ancho: 'calc(1px)', zonas: 'x,<script>' });
    expect(el.style.maxWidth).toBe('100%');
    expect(el.style.getPropertyValue('--mh-color')).toBe('#0B7A70');
  });

  it('un color con poco contraste se sustituye por el de la marca', () => {
    const el = montar({ tipo: 'hora', 'clave-publica': CLAVE, color: '#eeeeee' });
    expect(el.style.getPropertyValue('--mh-color')).toBe('#0B7A70');
  });

  it('sin clave pública no hay datos inventados ni red: se explica el motivo', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const el = montar({ tipo: 'divisas' });
    mostrarTodos();
    await vi.advanceTimersByTimeAsync(10);
    expect(fetch).not.toHaveBeenCalled();
    expect(texto(el)).toContain('Falta el atributo clave-publica');
  });

  it('reutiliza la respuesta mientras dura su vigencia aunque el widget se vuelva a montar', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => okHora());
    const primero = montar({ tipo: 'hora', 'clave-publica': CLAVE });
    mostrarTodos();
    await vi.advanceTimersByTimeAsync(10);
    primero.remove();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    visibles = [];
    montar({ tipo: 'hora', 'clave-publica': CLAVE });
    mostrarTodos();
    await vi.advanceTimersByTimeAsync(10);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('si la API falla muestra «no disponible» y nunca datos inventados', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => respuestaJson({ error: { codigo: 'DATOS_NO_DISPONIBLES' } }, 503));
    const el = montar({ tipo: 'divisas', 'clave-publica': CLAVE });
    mostrarTodos();
    await vi.advanceTimersByTimeAsync(10);
    expect(texto(el)).toContain('no disponibles');
  });
});

const sobre = (datos: unknown[]) =>
  respuestaJson({ datos, metadatos: { fuentes: [], fechaActualizacion: '', fechaCaducidad: new Date(Date.now() + 1e6).toISOString(), desactualizado: false } });

async function pintado(atributos: Record<string, string>, datos: unknown[]) {
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => sobre(datos));
  const el = montar({ 'clave-publica': CLAVE, ...atributos });
  mostrarTodos();
  await vi.advanceTimersByTimeAsync(10);
  const url = new URL(String(fetch.mock.calls[0]?.[0]));
  return { el, url, parametros: Object.fromEntries(url.searchParams) };
}

const MALO = '<img src=x onerror="alert(1)">';

describe('widgets de cada servicio', () => {
  it.each<[string, Record<string, string>, Record<string, string>]>([
    ['tiempo', {}, { ciudadId: 'la-habana-cu', dias: '2' }],
    ['tiempo', { 'ciudad-id': 'madrid-es', dias: '1', unidades: 'imperiales' }, { ciudadId: 'madrid-es', dias: '1', unidades: 'imperiales' }],
    ['tiempo', { 'ciudad-id': '../x', dias: '9' }, { ciudadId: 'la-habana-cu', dias: '2' }],
    ['noticias', {}, { cantidad: '5' }],
    ['noticias', { categoria: 'deportes', cantidad: '8', distribucion: 'cintillo' }, { categoria: 'deportes', cantidad: '8' }],
    ['noticias', { categoria: 'inventada', cantidad: '900' }, { cantidad: '5' }],
    ['apagones', { fecha: 'x' }, {}],
    ['horoscopo', { signo: 'leo' }, { signo: 'leo' }],
    ['horoscopo', { signo: 'gato' }, { signo: 'sagitario' }],
    ['paises', {}, { codigo: 'CU' }],
    ['paises', { codigo: 'es' }, { codigo: 'es' }],
    ['paises', { codigo: 'ESP' }, { codigo: 'CU' }],
    ['ciudades', {}, { pais: 'CU', cantidad: '5' }],
    ['ciudades', { pais: 'ES', cantidad: '3' }, { pais: 'ES', cantidad: '3' }],
    ['codigos-postales', {}, { pais: 'ES', codigo: '28004', cantidad: '5' }],
    ['codigos-postales', { pais: 'US', codigo: '33101' }, { pais: 'US', codigo: '33101', cantidad: '5' }],
    ['codigos-postales', { pais: 'CU', codigo: '?q=1' }, { pais: 'ES', codigo: '28004', cantidad: '5' }],
  ])('%s %o pide solo parámetros permitidos', async (tipo, atributos, esperado) => {
    vi.setSystemTime(new Date(2026, 11, 21, 12));
    const { url, parametros } = await pintado({ tipo, ...atributos }, []);
    expect(url.pathname).toBe(tipo === 'beisbol-cubano' ? '/v1/beisbol-cubano/lideres' : `/v1/${tipo}`);
    expect(parametros).toEqual(esperado);
  });

  it.each<[string, unknown[], string[]]>([
    ['tiempo', [{ ciudadId: 'la-habana-cu', ciudad: MALO, pais: 'Cuba', dia: 1, minima: 18, maxima: 27, lluvia: 0.9, simbolo: 'lightrain', descripcion: 'Lluvia por momentos', unidades: 'metricas' }], ['18°', '27°', '0,9 mm', 'Lluvia por momentos']],
    ['noticias', [{ id: 'a', titulo: MALO, enlace: 'javascript:alert(1)', fuente: { nombre: 'Fuente Ficticia' }, fechaPublicacion: '2026-12-21T10:00:00Z' }], ['Fuente Ficticia']],
    ['apagones', [{ parte: { fecha: '2026-12-19', disponibilidadMw: 1045, demandaMw: 2750, afectacionPrevistaMw: 1735 }, red: { estado: 'interconectado' }, centrales: [{ central: MALO, unidad: 1 }] }], ['1735 MW', '1045 MW', '2750 MW', 'interconectada', '1 unidad', '19/12/2026']],
    ['horoscopo', [{ signo: 'leo', nombre: 'Leo', simbolo: '♌', texto: MALO, animo: 'Ligereza' }], ['Leo', 'Ligereza', 'no es una predicción']],
    ['paises', [{ codigo: 'CU', nombre: MALO, capital: 'La Habana', poblacion: 10937203, moneda: 'CUP', prefijoTelefonico: '+53' }], ['La Habana', '10.937.203', 'CUP', '+53']],
    ['ciudades', [{ id: 1, nombre: MALO, region: 'La Habana', poblacion: 2163824, esCapital: true }], ['2.163.824', 'Capital']],
    ['codigos-postales', [{ codigo: '28004', lugar: MALO, region: 'Madrid', subregion: 'Madrid' }], ['28004', 'Madrid']],
  ])('T17 %s muestra los datos como texto, sin HTML ni enlaces inseguros', async (tipo, datos, esperados) => {
    const { el } = await pintado({ tipo }, datos);
    expect(el.shadowRoot?.querySelector('img')).toBeNull();
    expect(el.shadowRoot?.querySelector('a[href^="javascript"]')).toBeNull();
    // Apagones no muestra nombres: solo cifras y estados.
    if (tipo !== 'apagones') expect(texto(el)).toContain('<img src=x');
    for (const t of esperados) expect(texto(el)).toContain(t);
    expect(el.shadowRoot?.querySelector('footer a')?.getAttribute('href')).toBe(`https://maninhood-api-hub.pages.dev/fuentes#${tipo}`);
  });

  it('sin resultados lo dice, sin inventar nada', async () => {
    const { el } = await pintado({ tipo: 'codigos-postales' }, []);
    expect(texto(el)).toContain('Sin resultados');
  });
});

const partido = (cambios: Record<string, unknown>) => ({
  id: 'p', competicion: 'bundesliga', estado: 'final', fechaHoraUtc: '2026-12-21T18:00:00Z',
  local: { nombre: 'Local FC' }, visitante: { nombre: 'Visita FC' }, marcador: { local: 2, visitante: 1 }, ...cambios,
});
const titularFicticio = { id: 'a', titulo: MALO, enlace: 'javascript:alert(1)', deporte: 'beisbol', fuente: { nombre: 'Fuente Ficticia' }, fechaPublicacion: '2026-12-21T10:00:00Z' };

describe('cintillo', () => {
  const titulares = [{ ...titularFicticio, enlace: 'https://ejemplo.test/a' }, { ...titularFicticio, id: 'b', titulo: 'Segundo' }];

  it('es una sola fila de piezas, con la fuente dentro de su pieza', async () => {
    vi.setSystemTime(new Date('2026-12-21T10:31:00Z'));
    const { el } = await pintado({ tipo: 'noticias', distribucion: 'cintillo' }, titulares);
    const piezas = el.shadowRoot?.querySelectorAll('.cintillo > .cinta > .pista > ul > li') ?? [];
    expect(piezas).toHaveLength(2);
    expect(piezas[0]?.textContent).toContain('Béisbol · Fuente Ficticia · hace 31 min');
    expect(el.shadowRoot?.querySelector('img')).toBeNull();
    expect(el.shadowRoot?.querySelector('a[href^="javascript"]')).toBeNull();
    expect(el.shadowRoot?.querySelector('style')?.textContent).toContain('prefers-reduced-motion');
  });

  it.each([
    [false, 2],
    [true, 1],
  ])('si no cabe se desplaza (menos movimiento: %s)', async (reducido, listas) => {
    let medir: () => void = () => {};
    vi.stubGlobal('ResizeObserver', class {
      constructor(cb: () => void) { medir = cb; }
      observe() {}
      disconnect() {}
    });
    vi.stubGlobal('matchMedia', () => ({ matches: reducido }));
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(900);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
    const { el } = await pintado({ tipo: 'noticias', distribucion: 'cintillo' }, titulares);
    medir();
    medir();
    const copias = el.shadowRoot?.querySelectorAll('.pista > ul') ?? [];
    expect(copias).toHaveLength(listas);
    if (listas === 2) {
      expect(copias[1]?.getAttribute('aria-hidden')).toBe('true');
      expect([...(copias[1]?.querySelectorAll('a') ?? [])].every((a) => a.tabIndex === -1)).toBe(true);
    }
    vi.unstubAllGlobals();
  });

  it('el reloj avanza sin rehacer el cintillo', async () => {
    vi.setSystemTime(new Date('2026-12-21T10:00:00Z'));
    const { el } = await pintado({ tipo: 'hora', distribucion: 'cintillo' }, [{ zona: 'Europe/Madrid', desplazamientoUtc: '+01:00' }]);
    const hora = el.shadowRoot?.querySelector('[data-desplazamiento]');
    await vi.advanceTimersByTimeAsync(5000);
    expect(el.shadowRoot?.querySelector('[data-desplazamiento]')).toBe(hora);
    expect(hora?.textContent).toBe('11:00:05');
  });
});

describe('tiempo: cada ventana con su día', () => {
  const ventana = (dia: number, desde: string, hasta: string) => ({ ciudadId: 'la-habana-cu', ciudad: 'La Habana', pais: 'Cuba', dia, desde, hasta, minima: 22, maxima: 30, simbolo: 'lightrain', descripcion: 'Lluvia por momentos', unidades: 'metricas' });
  const datos = [ventana(1, '2026-12-22T08:00:00Z', '2026-12-23T08:00:00Z'), ventana(2, '2026-12-23T08:00:00Z', '2026-12-24T08:00:00Z')];

  it.each(['tarjeta', 'compacto', 'cintillo'])('%s rotula Hoy y Mañana aunque el pronóstico coincida', async (distribucion) => {
    vi.setSystemTime(new Date('2026-12-22T15:00:00Z'));
    const { el } = await pintado({ tipo: 'tiempo', distribucion }, datos);
    expect(texto(el)).toContain('Hoy · mar');
    expect(texto(el)).toContain('Mañana · mié');
  });

  it('omite la ventana ya terminada y no la llama Hoy', async () => {
    vi.setSystemTime(new Date('2026-12-23T15:00:00Z'));
    const { el } = await pintado({ tipo: 'tiempo' }, datos);
    expect(el.shadowRoot?.querySelectorAll('.dias li')).toHaveLength(1);
    expect(texto(el)).toContain('Hoy · mié');
  });
});

describe('widgets deportivos', () => {
  it.each<[string, Record<string, string>, Record<string, string>]>([
    ['marcadores', {}, { cantidad: '8' }],
    ['marcadores', { deporte: 'beisbol', competicion: 'mlb', estado: 'en_juego', cantidad: '3' }, { deporte: 'beisbol', competicion: 'mlb', estado: 'en_juego', cantidad: '3' }],
    ['marcadores', { deporte: 'ajedrez', competicion: '../x', cantidad: '99' }, { cantidad: '8' }],
    ['beisbol-cubano', { categoria: 'pitcheo', estadistica: 'so', equipo: 'IND' }, { categoria: 'pitcheo', estadistica: 'so', equipo: 'IND', cantidad: '5' }],
    ['beisbol-cubano', { categoria: '<b>', equipo: 'XXX', cantidad: '5' }, { cantidad: '5' }],
    ['noticias-deportes', { deporte: 'boxeo' }, { deporte: 'boxeo', cantidad: '5' }],
    ['noticias-deportes', { deporte: 'curling', fuente: '"x' }, { cantidad: '5' }],
  ])('%s %o pide solo parámetros permitidos', async (tipo, atributos, esperado) => {
    const { url, parametros } = await pintado({ tipo, ...atributos }, []);
    expect(url.pathname).toBe(tipo === 'beisbol-cubano' ? '/v1/beisbol-cubano/lideres' : `/v1/${tipo}`);
    expect(parametros).toEqual(esperado);
  });

  const casos: [string, unknown[], string[]][] = [
    ['marcadores', [partido({ estado: 'en_juego', local: { nombre: MALO } }), partido({ competicion: 'nba', estado: 'programado', marcador: null })], ['Bundesliga', 'NBA', '2 – 1', 'En juego', 'vs']],
    ['beisbol-cubano', [{ lugar: 1, nombre: MALO, equipo: 'GRA', valor: 0.438 }, { lugar: 2, nombre: 'Otro', equipo: 'SCU', valor: 12 }], ['GRA', '.438', '12']],
    ['noticias-deportes', [titularFicticio], ['Béisbol', 'Fuente Ficticia']],
  ];

  it.each(casos.flatMap((c) => ['tarjeta', 'compacto', 'cintillo'].map((v) => [...c, v] as const)))('T17 %s muestra texto seguro (%#)', async (tipo, datos, esperados, distribucion) => {
    const { el } = await pintado({ tipo, distribucion }, datos);
    expect(el.shadowRoot?.querySelector('img')).toBeNull();
    expect(el.shadowRoot?.querySelector('a[href^="javascript"]')).toBeNull();
    expect(texto(el)).toContain('<img src=x');
    for (const t of esperados) expect(texto(el)).toContain(t);
    expect(el.shadowRoot?.querySelectorAll('footer a')).toHaveLength(1);
  });

  it.each([
    [{}, 'Serie Nacional: promedio de bateo (AVE)'],
    [{ categoria: 'pitcheo' }, 'Serie Nacional: efectividad (PCL)'],
    [{ estadistica: 'hr' }, 'Serie Nacional: jonrones (HR)'],
    [{ estadistica: 'cb' }, 'Líderes de la Serie Nacional'],
  ])('béisbol: el título dice qué estadística se muestra (%o)', async (atributos: Record<string, string>, titulo) => {
    const { el } = await pintado({ tipo: 'beisbol-cubano', ...atributos }, []);
    expect(el.shadowRoot?.querySelector('h2')?.textContent).toBe(titulo);
  });

  it('marcadores: resalta lo que se juega y nunca inventa un 0-0', async () => {
    const { el } = await pintado({ tipo: 'marcadores' }, [partido({ estado: 'en_juego' }), partido({ marcador: null, estado: 'sin_resultado' })]);
    expect(el.shadowRoot?.querySelectorAll('li.vivo')).toHaveLength(1);
    expect(texto(el)).not.toContain('0 – 0');
    expect(texto(el)).toContain('Sin resultado');
  });
});
