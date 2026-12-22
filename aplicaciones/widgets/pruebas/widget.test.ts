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
