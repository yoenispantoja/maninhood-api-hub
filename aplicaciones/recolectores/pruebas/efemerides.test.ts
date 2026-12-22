import { env } from 'cloudflare:workers';
import { esquemaInstantaneaEfemerides } from '@maninhood/contratos';
import { beforeEach, describe, expect, it } from 'vitest';
import wikipediaEn from '../../../pruebas/fixtures/efemerides/wikipedia-en-ejemplo.json';
import wikipediaEs from '../../../pruebas/fixtures/efemerides/wikipedia-es-ejemplo.json';
import { ejecutarColector, type EntornoColectores } from '../src/colectores/ejecutor.js';
import { categoriaDe, colectorEfemerides, construirDestacadas, construirDia, cubaRecientes, deBaseCuba, frasePersona, puntuacion } from '../src/colectores/efemerides.js';

// 11:20 en La Habana (UTC−4): el día de Cuba es el 19.
const AHORA = new Date('2026-12-19T15:20:00Z');
const entorno = (): EntornoColectores => ({ ...env, MODO: 'staging', RECOLECCION_HABILITADA: 'true', MAXIMO_LLAMADAS_DIA: '150', MAXIMO_ESCRITURAS_DIA: '250' });
const clave = (dia: string) => `datos:1:efemerides:${dia}`;
const mas = (horas: number) => new Date(AHORA.getTime() + horas * 3_600_000);

const deTipo = (dia: ReturnType<typeof construirDia>, tipo: string) => dia.filter((e) => e.tipo === tipo);

describe('efemérides: construcción de las listas (funciones puras, fixtures sintéticos)', () => {
  it('las destacadas conservan el orden y la línea de Wikipedia, sin contraste ni notas de imagen', () => {
    const dia = construirDestacadas(wikipediaEs, 2026);
    expect(dia.map((e) => e.anio)).toEqual([1990, 1911, 1867, 1815]);
    expect(dia[0]).toMatchObject({ tipo: 'destacadas', titulo: 'Persona Ficticia', descripcion: 'Persona Ficticia, política de pruebas, inicia su mandato ficticio.' });
    expect(dia[1]).toMatchObject({ titulo: 'Novelista Inventado', enlace: 'https://es.wikipedia.org/wiki/Novelista_Inventado' });
    expect(dia[0]).not.toHaveProperty('detalle');
  });

  it('los acontecimientos exigen contraste en inglés y enlace a es.wikipedia.org, con Cuba primero', () => {
    const acontecimientos = deTipo(construirDia(wikipediaEs, wikipediaEn, 2026), 'acontecimientos');
    expect(acontecimientos.map((e) => e.anio)).toEqual([1901, 2022, 1923, 1985]);
    expect(acontecimientos[0]).toMatchObject({ titulo: 'Teatro ficticio', descripcion: 'Se inaugura en La Habana un teatro ficticio de pruebas.' });
  });

  it('personas: primero cubanas, luego confirmadas en inglés y luego las más recientes, en una sola línea', () => {
    const dia = construirDia(wikipediaEs, wikipediaEn, 2026);
    expect(deTipo(dia, 'nacimientos').map((e) => e.descripcion)).toEqual([
      'Nace Poeta Inventada, escritora cubana.',
      'Nace Músico Inventado, cantante de pruebas.',
      'Nace Joven Inventado, futbolista de pruebas.',
    ]);
    expect(deTipo(dia, 'fallecimientos').map((e) => e.descripcion)).toEqual(['Fallece Músico Inventado, cantante de pruebas.', 'Fallecen los hermanos Inventados, inventores de pruebas.']);
    expect(deTipo(dia, 'nacimientos')[0]).toMatchObject({ titulo: 'Poeta Inventada', enlace: 'https://es.wikipedia.org/wiki/Poeta_Inventada' });
  });

  it('como mucho 10 personas por lista', () => {
    const births = Array.from({ length: 40 }, (_, i) => ({ year: 1900 + i, text: `Persona ${i}, de pruebas.`, pages: [{ title: `Persona ${i}`, content_urls: { desktop: { page: `https://es.wikipedia.org/wiki/P${i}` } } }] }));
    const lista = deTipo(construirDia({ births }, wikipediaEn, 2026), 'nacimientos');
    expect(lista).toHaveLength(10);
    expect(lista[0]?.anio).toBe(1939);
  });

  it('un día sin selección de portada usa como destacadas los acontecimientos verificados', () => {
    const destacadas = deTipo(construirDia({ ...wikipediaEs, selected: [] }, wikipediaEn, 2026), 'destacadas');
    expect(destacadas.map((e) => e.anio)).toEqual([2022, 1985, 1923, 1901]);
  });

  it('frases de nacimiento y fallecimiento', () => {
    expect(frasePersona('Joe Inventado, músico (n. 1944)', 'fallecimientos')).toBe('Fallece Joe Inventado, músico.');
    expect(frasePersona('Las hermanas Inventadas (f. 2003).', 'nacimientos')).toBe('Nacen las hermanas Inventadas.');
  });

  it('hechos de Cuba desde Wikipedia: solo desde 2021 y que mencionen a Cuba', () => {
    expect(cubaRecientes(wikipediaEs, 2026).map((e) => [e.anio, e.tipo])).toEqual([[2022, 'cuba']]);
  });

  it('hechos de la base propia: redacción intacta y enlace solo si Wikipedia publica a la misma persona y año', () => {
    const dia = construirDia(wikipediaEs, wikipediaEn, 2026);
    const conEnlace = deBaseCuba({ mes: 12, dia: 19, anio: 1930, texto: 'Nace Poeta Inventada en La Habana.' }, dia);
    expect(conEnlace).toMatchObject({ tipo: 'cuba', titulo: 'Poeta Inventada en La Habana', descripcion: 'Nace Poeta Inventada en La Habana.', enlace: 'https://es.wikipedia.org/wiki/Poeta_Inventada' });
    expect(deBaseCuba({ mes: 12, dia: 19, anio: 1931, texto: 'Nace Poeta Inventada en La Habana.' }, dia).enlace).toBeUndefined();
  });

  it('con menos de 3 rechaza el día (se conserva lo anterior) y descarta el año en curso', () => {
    expect(() => construirDestacadas({ selected: wikipediaEs.selected.slice(0, 2) }, 2026)).toThrow('mínimo 3');
    expect(() => construirDestacadas(wikipediaEs, 1800)).toThrow('mínimo 3');
  });

  it('formato inesperado y respuestas hostiles', () => {
    expect(() => construirDestacadas({ selected: 'no' }, 2026)).toThrow('formato inesperado');
    expect(() => construirDestacadas({ selected: new Array(2001).fill({}) }, 2026)).toThrow('formato inesperado');
    const sucio = { selected: [{ text: 5, year: 1900, pages: [] }, { text: 'x', year: 1.5, pages: [] }, null, ...wikipediaEs.selected] };
    expect(construirDestacadas(sucio, 2026)).toHaveLength(4);
    const conEtiquetas = { selected: wikipediaEs.selected.map((e) => ({ ...e, text: `<script>x</script>${e.text}` })) };
    expect(construirDestacadas(conEtiquetas, 2026).every((e) => !e.descripcion.includes('<'))).toBe(true);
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
function wikimedia(opciones: { fallar?: boolean; vacio?: boolean; conEtag?: boolean } = {}) {
  const peticiones: { url: URL; cabeceras: Headers }[] = [];
  const fetchFalso: typeof fetch = async (entrada, init) => {
    const url = new URL(String(entrada instanceof Request ? entrada.url : entrada));
    const cabeceras = new Headers(init?.headers);
    peticiones.push({ url, cabeceras });
    if (url.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /w/\n', { headers: { 'Content-Type': 'text/plain' } });
    const m = /^\/feed\/v1\/wikipedia\/(es|en)\/onthisday\/selected\/(\d{2})\/(\d{2})$/.exec(url.pathname);
    if (!m || opciones.fallar) return new Response('boom', { status: 500 });
    const cuerpo = opciones.vacio ? { selected: [] } : m[1] === 'es' ? wikipediaEs : wikipediaEn;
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

  it('aprobadas: una pasada hace una sola llamada (destacadas en español) y publica una instantánea válida con crédito CC BY-SA', async () => {
    await aprobar();
    const p = wikimedia();
    const r = await ejecutarColector(entorno(), colectorEfemerides, AHORA, p, { modo: 'ciclo' });
    expect(r).toMatchObject({ resultado: 'publicada', escrituras: 1 });
    expect(lecturas(p).map((q) => q.url.pathname)).toEqual(['/feed/v1/wikipedia/es/onthisday/selected/12/19']);
    expect(p.peticiones.every((q) => q.cabeceras.get('User-Agent')?.startsWith('ManinHoodApiHub/'))).toBe(true);
    const guardada = esquemaInstantaneaEfemerides.parse(await env.DATOS_KV.get(clave('12-19'), 'json'));
    expect(guardada.esFixture).toBe(false);
    expect(guardada.datos).toHaveLength(4);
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
    expect(lecturas(p2).map((q) => q.url.pathname.slice(-5))).toEqual(['12/20']);
    const p3 = wikimedia();
    await ejecutarColector(entorno(), colectorEfemerides, mas(4), p3, { modo: 'ciclo' });
    expect(lecturas(p3).map((q) => q.url.pathname.slice(-5))).toEqual(['12/21']);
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
    expect(relectura).toHaveLength(1);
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

  it('sin destacadas suficientes no publica ese día', async () => {
    await aprobar();
    const r = await ejecutarColector(entorno(), colectorEfemerides, AHORA, wikimedia({ vacio: true }), { modo: 'manual' });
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
