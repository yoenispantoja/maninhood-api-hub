import { env } from 'cloudflare:workers';
import { esquemaInstantaneaEfemerides } from '@maninhood/contratos';
import { beforeEach, describe, expect, it } from 'vitest';
import wikipediaEn from '../../../pruebas/fixtures/efemerides/wikipedia-en-ejemplo.json';
import wikipediaEs from '../../../pruebas/fixtures/efemerides/wikipedia-es-ejemplo.json';
import { ejecutarColector, type EntornoColectores } from '../src/colectores/ejecutor.js';
import { categoriaDe, colectorEfemerides, construirDia, detalleDe, puntuacion } from '../src/colectores/efemerides.js';

// 11:20 en La Habana (UTC−4): el día de Cuba es el 19.
const AHORA = new Date('2026-12-19T15:20:00Z');
const entorno = (): EntornoColectores => ({ ...env, MODO: 'staging', RECOLECCION_HABILITADA: 'true', MAXIMO_LLAMADAS_DIA: '150', MAXIMO_ESCRITURAS_DIA: '250' });
const clave = (dia: string) => `datos:1:efemerides:${dia}`;
const mas = (horas: number) => new Date(AHORA.getTime() + horas * 3_600_000);

describe('efemérides: construcción del día (función pura)', () => {
  it('conserva solo lo verificado, ordena Cuba primero y enlaza al artículo', () => {
    const dia = construirDia(wikipediaEs, wikipediaEn, 2026);
    // Q6 (sin contraste) y Q7 (enlace ajeno a es.wikipedia.org) quedan fuera.
    expect(dia.map((e) => e.anio)).toEqual([1901, 1923, 1967, 1985, 1815].sort((a, b) => dia.findIndex((e) => e.anio === a) - dia.findIndex((e) => e.anio === b)));
    expect(dia).toHaveLength(5);
    expect(dia[0]).toMatchObject({ anio: 1901, categoria: 'cultura', enlace: 'https://es.wikipedia.org/wiki/Teatro_ficticio', titulo: 'Teatro ficticio' });
    expect(dia.every((e) => e.enlace?.startsWith('https://es.wikipedia.org/wiki/'))).toBe(true);
    expect(dia.map((e) => e.categoria)).toEqual(expect.arrayContaining(['cultura', 'deporte', 'ciencia', 'historia']));
  });

  it('descarta acontecimientos del año en curso o futuros', () => {
    expect(() => construirDia(wikipediaEs, wikipediaEn, 1900)).toThrow('mínimo 3');
  });

  it('con menos de 3 verificadas rechaza el día (se conserva lo anterior)', () => {
    const poco = { events: wikipediaEn.events.slice(0, 2) };
    expect(() => construirDia(wikipediaEs, poco, 2026)).toThrow('mínimo 3');
  });

  it('formato inesperado y respuestas hostiles', () => {
    expect(() => construirDia({ events: 'no' }, wikipediaEn, 2026)).toThrow('formato inesperado');
    expect(() => construirDia({ events: new Array(2001).fill({}) }, wikipediaEn, 2026)).toThrow('formato inesperado');
    // Elementos sin año entero, sin texto o con tipos erróneos se ignoran sin romper.
    const sucio = { events: [{ text: 5, year: 1900, pages: [] }, { text: 'x', year: 1.5, pages: [] }, null, ...wikipediaEs.events] };
    expect(construirDia(sucio, wikipediaEn, 2026)).toHaveLength(5);
  });

  it('el texto del proveedor no pasa con etiquetas', () => {
    const es = { events: wikipediaEs.events.map((e) => ({ ...e, text: `<script>x</script>${e.text}` })) };
    const dia = construirDia(es, wikipediaEn, 2026);
    expect(dia.every((e) => !e.descripcion.includes('<'))).toBe(true);
  });

  it('elige el artículo del acontecimiento, explica qué pasó y no describe lugares ni conceptos genéricos', () => {
    const enlace = (t: string) => ({ content_urls: { desktop: { page: `https://es.wikipedia.org/wiki/${t}` } } });
    const evento = (year: number, text: string, pages: unknown[]) => ({ year, text, pages });
    const es = {
      events: [
        evento(1953, 'en Ciudad de Pruebas asaltan el cuartel ficticio.', [
          { title: 'Ciudad_de_Pruebas', wikibase_item: 'Q1', extract: 'Ciudad de Pruebas es una ciudad.', coordinates: { lat: 1, lon: 1 }, ...enlace('Ciudad') },
          { title: 'Asalto_ficticio', wikibase_item: 'Q2', extract: 'El asalto ficticio ,ocurrido en 1953, fue un hecho de prueba.', ...enlace('Asalto') },
        ]),
        evento(1947, 'un jugador ficticio es el primero en llegar a una liga inventada para estas pruebas.', [{ title: 'Deporte', wikibase_item: 'Q3', extract: 'El deporte es una actividad.', ...enlace('Deporte') }]),
        evento(2020, 'conjunción de dos planetas.', [{ title: 'Conjunción', wikibase_item: 'Q4', extract: 'Dos astros están en conjunción cuando se ven juntos.', ...enlace('Conjuncion') }]),
      ],
    };
    const en = { events: [evento(1953, 'x', [{ wikibase_item: 'Q2' }]), evento(1947, 'x', [{ wikibase_item: 'Q3' }]), evento(2020, 'x', [{ wikibase_item: 'Q4' }])] };
    const [asalto, jugador, conjuncion] = construirDia(es, en, 2026);
    expect(asalto).toMatchObject({ titulo: 'Asalto ficticio', descripcion: 'En Ciudad de Pruebas asaltan el cuartel ficticio.', detalle: 'El asalto ficticio, ocurrido en 1953, fue un hecho de prueba.' });
    expect(jugador?.titulo).toMatch(/^Un jugador ficticio/);
    expect(jugador?.detalle).toBeUndefined();
    expect(conjuncion?.detalle).toContain('Dos astros');
  });

  it('el detalle termina en frase completa y cabe en el contrato', () => {
    const detalle = detalleDe('Una frase de prueba bastante corriente. '.repeat(40));
    expect(detalle.length).toBeLessThanOrEqual(480);
    expect(detalle.endsWith('corriente.')).toBe(true);
    expect(detalleDe('palabra '.repeat(200)).endsWith('…')).toBe(true);
  });

  it('categorías y puntuación sin tildes', () => {
    expect(categoriaDe('Final del Campeonato de Béisbol')).toBe('deporte');
    expect(categoriaDe('Descubren un cometa')).toBe('ciencia');
    expect(categoriaDe('Se estrena la película')).toBe('cultura');
    expect(categoriaDe('Firma de un tratado')).toBe('historia');
    expect(puntuacion('Ocurre en La Habana')).toBe(4);
    expect(puntuacion('Sale un álbum de rock')).toBe(2);
    expect(puntuacion('Sin relación')).toBe(0);
  });
});

/** fetch falso de Wikimedia: sirve los fixtures por fecha y registra las peticiones. */
function wikimedia(opciones: { fallar?: boolean; sinEn?: boolean; conEtag?: boolean } = {}) {
  const peticiones: { url: URL; cabeceras: Headers }[] = [];
  const fetchFalso: typeof fetch = async (entrada, init) => {
    const url = new URL(String(entrada instanceof Request ? entrada.url : entrada));
    const cabeceras = new Headers(init?.headers);
    peticiones.push({ url, cabeceras });
    if (url.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /w/\n', { headers: { 'Content-Type': 'text/plain' } });
    const m = /^\/feed\/v1\/wikipedia\/(es|en)\/onthisday\/events\/(\d{2})\/(\d{2})$/.exec(url.pathname);
    if (!m || opciones.fallar) return new Response('boom', { status: 500 });
    const cuerpo = m[1] === 'es' ? wikipediaEs : opciones.sinEn ? { events: [] } : wikipediaEn;
    return new Response(JSON.stringify(cuerpo), {
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...(opciones.conEtag && { ETag: '"abc"', 'Last-Modified': 'Sat, 19 Dec 2026 00:00:00 GMT' }) },
    });
  };
  return { fetch: fetchFalso, peticiones, esperar: async () => undefined };
}
const lecturas = (p: ReturnType<typeof wikimedia>) => p.peticiones.filter((q) => q.url.pathname !== '/robots.txt');

const aprobar = () => env.REGISTRO_D1.exec("UPDATE fuentes_servicio SET estado = 'aprobado', lecturas_json = '{}', robots = 'sin_comprobar', robots_comprobado_en = NULL WHERE servicio_id = 'efemerides'");

beforeEach(async () => {
  for (const d of ['12-19', '12-20', '12-21', '12-22']) await env.DATOS_KV.delete(clave(d));
  await env.REGISTRO_D1.exec("DELETE FROM ejecuciones; DELETE FROM ejecuciones_fuente; DELETE FROM incidencias; UPDATE fuentes_servicio SET estado = 'pendiente', es_ejemplo = 0, lecturas_json = '{}', robots = 'sin_comprobar', robots_comprobado_en = NULL");
});

describe('efemérides: ejecutor → KV', () => {
  it('fuentes pendientes nunca publican (licencia sin aprobar)', async () => {
    const p = wikimedia();
    const r = await ejecutarColector(entorno(), colectorEfemerides, AHORA, p, { modo: 'ciclo' });
    expect(r).toMatchObject({ resultado: 'omitida', motivo: 'sin fuente aprobada' });
    expect(p.peticiones).toHaveLength(0);
  });

  it('aprobadas: una pasada baja un solo día (es + cotejo en) y publica una instantánea válida con crédito CC BY-SA', async () => {
    await aprobar();
    const p = wikimedia();
    const r = await ejecutarColector(entorno(), colectorEfemerides, AHORA, p, { modo: 'ciclo' });
    expect(r).toMatchObject({ resultado: 'publicada', escrituras: 1 });
    expect(lecturas(p).map((q) => q.url.pathname)).toEqual(['/feed/v1/wikipedia/es/onthisday/events/12/19', '/feed/v1/wikipedia/en/onthisday/events/12/19']);
    expect(p.peticiones.every((q) => q.cabeceras.get('User-Agent')?.startsWith('ManinHoodApiHub/'))).toBe(true);
    const guardada = esquemaInstantaneaEfemerides.parse(await env.DATOS_KV.get(clave('12-19'), 'json'));
    expect(guardada.esFixture).toBe(false);
    expect(guardada.datos).toHaveLength(5);
    expect(guardada.fuentes.map((f) => f.atribucion).join(' ')).toContain('CC BY-SA 4.0');
    expect(guardada.fuentes[0]?.atribucion).toContain('https://creativecommons.org/licenses/by-sa/4.0/');
    expect(guardada.fechaCaducidad).toBe('2027-01-18T15:20:00.000Z'); // 30 días
    expect(await env.DATOS_KV.get(clave('12-20'))).toBeNull();
  });

  it('las siguientes pasadas del día avanzan a los días siguientes sin repetir los vigentes', async () => {
    await aprobar();
    await ejecutarColector(entorno(), colectorEfemerides, AHORA, wikimedia(), { modo: 'ciclo' });
    const p2 = wikimedia();
    await ejecutarColector(entorno(), colectorEfemerides, mas(2), p2, { modo: 'ciclo' });
    expect(lecturas(p2).map((q) => q.url.pathname.slice(-5))).toEqual(['12/20', '12/20']);
    const p3 = wikimedia();
    await ejecutarColector(entorno(), colectorEfemerides, mas(4), p3, { modo: 'ciclo' });
    expect(lecturas(p3).map((q) => q.url.pathname.slice(-5))).toEqual(['12/21', '12/21']);
    // Cobertura de la pasada completa: hoy y dos días más; luego nada hasta que venza la vigencia.
    const p4 = wikimedia();
    const r4 = await ejecutarColector(entorno(), colectorEfemerides, mas(6), p4, { modo: 'ciclo' });
    expect(r4).toMatchObject({ resultado: 'sin_cambios', escrituras: 0 });
    expect(lecturas(p4)).toHaveLength(0);
    expect(await env.DATOS_KV.get(clave('12-22'))).toBeNull();
  });

  it('no usa lectura condicional: pasada la vigencia pide el cuerpo completo aunque haya ETag y reescribe una vez al día', async () => {
    await aprobar();
    const temprano = new Date('2026-12-19T04:30:00Z'); // 00:30 del 19 en Cuba
    await ejecutarColector(entorno(), colectorEfemerides, temprano, wikimedia({ conEtag: true }), { modo: 'manual' });
    const antes = esquemaInstantaneaEfemerides.parse(await env.DATOS_KV.get(clave('12-19'), 'json'));
    const p = wikimedia({ conEtag: true });
    const tarde = new Date('2026-12-20T03:30:00Z'); // 23:30 del 19 en Cuba: 23 h después, pasada la vigencia de 20 h
    await ejecutarColector(entorno(), colectorEfemerides, tarde, p, { modo: 'manual' });
    const relectura = lecturas(p).filter((q) => q.url.pathname.endsWith('/12/19'));
    expect(relectura).toHaveLength(2);
    expect(relectura.every((q) => !q.cabeceras.has('If-None-Match') && !q.cabeceras.has('If-Modified-Since'))).toBe(true);
    const despues = esquemaInstantaneaEfemerides.parse(await env.DATOS_KV.get(clave('12-19'), 'json'));
    expect(despues.datos).toEqual(antes.datos);
    expect(despues.versionDatos).not.toBe(antes.versionDatos); // el día de los datos entra en la huella
    expect(despues.fechaActualizacion).toBe(tarde.toISOString());
  });

  it('el proveedor caído conserva lo publicado, deja una incidencia y no escribe', async () => {
    await aprobar();
    await ejecutarColector(entorno(), colectorEfemerides, AHORA, wikimedia(), { modo: 'manual' });
    const antes = await env.DATOS_KV.get(clave('12-19'));
    const r = await ejecutarColector(entorno(), colectorEfemerides, mas(25), wikimedia({ fallar: true }), { modo: 'manual' });
    expect(r.resultado).toBe('error');
    expect(await env.DATOS_KV.get(clave('12-19'))).toBe(antes);
    const incidencias = await env.REGISTRO_D1.prepare("SELECT COUNT(*) AS n FROM incidencias WHERE servicio_id = 'efemerides'").first<{ n: number }>();
    expect(incidencias?.n).toBe(1);
  });

  it('sin contraste suficiente en inglés no publica ese día', async () => {
    await aprobar();
    const r = await ejecutarColector(entorno(), colectorEfemerides, AHORA, wikimedia({ sinEn: true }), { modo: 'manual' });
    expect(r.resultado).toBe('error');
    expect(r.motivo).toContain('verificables');
    expect(await env.DATOS_KV.get(clave('12-19'))).toBeNull();
  });

  it('prueba en seco: lee aunque estén pendientes y no escribe KV', async () => {
    const r = await ejecutarColector(entorno(), colectorEfemerides, AHORA, wikimedia(), { modo: 'prueba' });
    expect(r.instantaneas[0]).toMatchObject({ segmento: '12-19', cambiaria: true });
    expect(await env.DATOS_KV.get(clave('12-19'))).toBeNull();
  });

  it('las fuentes de ejemplo solo valen en local', async () => {
    await env.REGISTRO_D1.exec("UPDATE fuentes_servicio SET estado = 'aprobado', es_ejemplo = 1 WHERE servicio_id = 'efemerides'");
    expect((await ejecutarColector(entorno(), colectorEfemerides, AHORA, wikimedia(), { modo: 'manual' })).motivo).toBe('sin fuente aprobada');
  });
});
