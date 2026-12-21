import { env } from 'cloudflare:workers';
import { esquemaInstantaneaNoticias, type Regla } from '@maninhood/contratos';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import feedCuba from '../../../pruebas/fixtures/noticias/ejemplo-cuba.rss.xml';
import feedDeportes from '../../../pruebas/fixtures/noticias/ejemplo-deportes.atom.xml';
import conDoctype from '../../../pruebas/fixtures/noticias/con-doctype.rss.xml';
import malformado from '../../../pruebas/fixtures/noticias/malformado.rss.xml';
import feedJson from '../../../pruebas/fixtures/noticias/ejemplo.feed.json';
import { deduplicar, similitud } from '../src/noticias/duplicados.js';
import { ErrorFeed, analizarFeed } from '../src/noticias/feed.js';
import { HOST_FIXTURES, fechasRelativas, fetchConFixtures } from '../src/noticias/fixtures.js';
import { MAX_POR_FUENTE, normalizarElementos } from '../src/noticias/normalizar.js';
import { probarFuente, recopilar, vistaPrevia, type EntornoNoticias } from '../src/noticias/pipeline.js';
import { crearClasificador } from '../src/noticias/reglas.js';
import { listarReglas } from '../src/noticias/repositorio.js';
import { casa, robotsPermite } from '../src/noticias/robots.js';
import { enlaceCanonico, recortar, textoPlano } from '../src/noticias/texto.js';

const AHORA = new Date('2026-12-19T15:00:00Z');
const rss = fechasRelativas(feedCuba, AHORA);
const atom = fechasRelativas(feedDeportes, AHORA);
const fuenteBase = { id: 'ejemplo-cuba', idioma: 'es', usoPermitido: 'titular_enlace_resumen' as const, permiteImagen: true };
const nadaExcluido = () => false;

describe('RECOPILAR: análisis de feeds', () => {
  it('RSS 2.0: titular, enlace, descripción sin HTML, fecha, categoría e imagen', () => {
    const feed = analizarFeed(rss);
    expect(feed.formato).toBe('rss');
    expect(feed.idioma).toBe('es-cu');
    expect(feed.elementos).toHaveLength(6);
    const [primero] = feed.elementos;
    expect(primero?.titulo).toBe('Ejemplo: La Habana prueba un nuevo horario de guaguas');
    expect(primero?.descripcion).toBe('Texto de ejemplo para probar el recolector: el resumen sale de la descripción del feed & nunca del artículo.');
    expect(primero?.categorias).toEqual(['Sociedad']);
    expect(primero?.imagen).toBe('https://ejemplo-cuba.maninhood.test/foto-guaguas.jpg');
    expect(feed.elementos[2]?.fecha).toBe(new Date(AHORA.getTime() - 8 * 3_600_000).toISOString());
  });

  it('Atom 1.0: enlace alternate, published/updated, category term y xml:lang', () => {
    const feed = analizarFeed(atom);
    expect(feed).toMatchObject({ formato: 'atom', idioma: 'es' });
    expect(feed.elementos.map((e) => e.enlace)).toEqual([
      'https://ejemplo-deportes.maninhood.test/cronica-industriales',
      'https://ejemplo-deportes.maninhood.test/champions',
      'https://ejemplo-deportes.maninhood.test/dodgers',
    ]);
    expect(feed.elementos[1]?.categorias).toEqual(['Fútbol']);
  });

  it('JSON Feed 1.1', () => {
    const feed = analizarFeed(fechasRelativas(JSON.stringify(feedJson), AHORA));
    expect(feed.formato).toBe('jsonfeed');
    expect(feed.elementos[0]).toMatchObject({ titulo: 'Ejemplo: ETECSA amplía la cobertura de internet', categorias: ['Tecnología'] });
  });

  it('rechaza feeds cortados, desconocidos o con DOCTYPE/ENTITY (sin expandir entidades)', () => {
    expect(() => analizarFeed(malformado)).toThrow(ErrorFeed);
    expect(() => analizarFeed('<html><body>no es un feed</body></html>')).toThrow('Formato de feed no reconocido');
    expect(() => analizarFeed(conDoctype)).toThrow('DOCTYPE');
    expect(() => analizarFeed('{"version":"otra","items":[]}')).toThrow('No es un JSON Feed');
  });
});

describe('CONSTRUIR: normalización', () => {
  it('limpia texto, recorta y canoniza enlaces sin parámetros de seguimiento', () => {
    expect(textoPlano('<p>Hola &amp;lt;b&amp;gt; <script>x()</script>mundo&nbsp;&#161;</p>')).toBe('Hola mundo ¡');
    expect(recortar('uno dos tres cuatro', 12)).toBe('uno dos…');
    expect(enlaceCanonico('https://Ejemplo.test/a/?utm_source=x&b=2&fbclid=1#frag')).toBe('https://ejemplo.test/a?b=2');
    expect(enlaceCanonico('javascript:alert(1)')).toBeNull();
    expect(enlaceCanonico('http://ejemplo.test/')).toBeNull();
  });

  it('acepta solo titular + enlace https + fecha en ventana, con motivos de rechazo', async () => {
    const { elementos, idioma } = analizarFeed(rss);
    const excluir = crearClasificador(await listarReglas(env.REGISTRO_D1)).excluida;
    const { aceptados, rechazados } = await normalizarElementos(elementos, fuenteBase, AHORA, excluir, idioma);
    expect(aceptados.map((a) => a.titulo)).toEqual([
      'Ejemplo: La Habana prueba un nuevo horario de guaguas',
      'Ejemplo: Industriales gana en la Serie Nacional de béisbol',
      'Ejemplo: Nuevo parte de la Unión Eléctrica anuncia apagones',
    ]);
    expect(rechazados.map((r) => r.motivo).sort()).toEqual(['Más antigua que 48 h', 'Sin enlace https válido', 'Titular excluido por una regla de exclusión']);
    const [guaguas] = aceptados;
    expect(guaguas).toMatchObject({ enlace: 'https://ejemplo-cuba.maninhood.test/guaguas', idioma: 'es', imagen: 'https://ejemplo-cuba.maninhood.test/foto-guaguas.jpg' });
    expect(guaguas?.id).toMatch(/^[a-f0-9]{16}$/);
  });

  it('respeta el uso permitido: sin resumen ni imagen si la fuente no los autoriza', async () => {
    const { aceptados } = await normalizarElementos(analizarFeed(rss).elementos, { ...fuenteBase, usoPermitido: 'titular_enlace', permiteImagen: false }, AHORA, nadaExcluido, null);
    expect(aceptados.every((a) => a.resumen === null && a.imagen === null)).toBe(true);
  });

  it(`como mucho ${MAX_POR_FUENTE} por fuente, las más recientes`, async () => {
    const elementos = Array.from({ length: 20 }, (_, i) => ({
      titulo: `Ejemplo ${i}`,
      enlace: `https://ejemplo.test/${i}`,
      descripcion: '',
      fecha: new Date(AHORA.getTime() - i * 60_000).toISOString(),
      categorias: [],
      imagen: null,
    }));
    const { aceptados, rechazados } = await normalizarElementos(elementos, fuenteBase, AHORA, nadaExcluido, null);
    expect(aceptados).toHaveLength(MAX_POR_FUENTE);
    expect(aceptados[0]?.titulo).toBe('Ejemplo 0');
    expect(rechazados).toHaveLength(4);
  });

  it('deduplica por id y por titular parecido (≥ 0,84) conservando el primero', () => {
    expect(similitud('Industriales gana en la Serie Nacional', 'Industriales gana en la Serie Nacional.')).toBe(1);
    expect(similitud('Industriales gana', 'Cambio de horario de guaguas')).toBeLessThan(0.5);
    const { unicos, duplicados } = deduplicar([
      { id: 'a', titulo: 'Industriales gana en la Serie Nacional de béisbol' },
      { id: 'b', titulo: 'Ejemplo: Industriales gana en la Serie Nacional de beisbol' },
      { id: 'a', titulo: 'Otro titular con el mismo enlace' },
      { id: 'c', titulo: 'Apagones en La Habana' },
    ]);
    expect(unicos.map((u) => u.id)).toEqual(['a', 'c']);
    expect(duplicados.map((d) => d.de)).toEqual(['a', 'a']);
  });

  it('clasifica con reglas transparentes: palabras, prefijos, fuente y pistas', () => {
    const reglas: Regla[] = [
      { id: '1', tipo: 'palabra', valor: 'béisbol|grandes ligas|pelotero*', categoria: 'deportes', etiqueta: 'beisbol', peso: 3, activa: true },
      { id: '2', tipo: 'palabra', valor: 'deportaci*', categoria: 'migracion', etiqueta: null, peso: 3, activa: true },
      { id: '3', tipo: 'fuente', valor: 'mlb-es', categoria: 'deportes', etiqueta: 'mlb', peso: 3, activa: true },
      { id: '4', tipo: 'palabra', valor: 'gol', categoria: 'deportes', etiqueta: null, peso: 1, activa: true },
      { id: '5', tipo: 'palabra', valor: 'cuba', categoria: 'cuba', etiqueta: null, peso: 3, activa: false },
    ];
    const c = crearClasificador(reglas);
    const fuente = { id: 'otra', categorias: [] as const, etiquetas: [] as const };
    expect(c.clasificar({ titulo: 'Los Dodgers firman a un PELOTERO cubano', resumen: null }, fuente)).toEqual({ categorias: ['deportes'], etiquetas: ['beisbol'] });
    expect(c.clasificar({ titulo: 'Aumentan las deportaciones', resumen: null }, fuente).categorias).toEqual(['migracion']);
    // Peso 1 no llega al umbral; la regla de Cuba está inactiva: queda «general».
    expect(c.clasificar({ titulo: 'Un gol en Cuba', resumen: null }, fuente)).toEqual({ categorias: ['general'], etiquetas: [] });
    expect(c.clasificar({ titulo: 'Crónica', resumen: null }, { id: 'mlb-es', categorias: ['internacional'], etiquetas: ['usa'] })).toEqual({
      categorias: ['deportes', 'internacional'],
      etiquetas: ['usa', 'mlb'],
    });
    // Palabra completa: «golpe» no activa «gol».
    expect(c.clasificar({ titulo: 'Golpe de calor', resumen: null }, fuente).categorias).toEqual(['general']);
  });
});

describe('reglas sembradas: deportes con titulares reales', () => {
  it('un titular real de deportes (Baseball5) cae en deportes y los de otras áreas no', async () => {
    const c = crearClasificador(await listarReglas(env.REGISTRO_D1));
    const fuente = { id: 'asere', categorias: [] as const, etiquetas: [] as const };
    expect(c.clasificar({ titulo: 'Subcampeona mundial cubana de Baseball5 habría abandonado la delegación en Miami', resumen: null }, fuente).categorias).toContain('deportes');
    expect(c.clasificar({ titulo: 'Atleta cubano gana el torneo de ajedrez', resumen: null }, fuente).categorias).toContain('deportes');
    expect(c.clasificar({ titulo: 'El Gobierno anuncia nuevas medidas económicas', resumen: null }, fuente).categorias).not.toContain('deportes');
  });

});

describe('robots.txt', () => {
  const robots = `
User-agent: *
Disallow: /privado/
Allow: /privado/feed.xml

User-agent: maninhoodapihub
Disallow: /rss
`;
  it('aplica el grupo propio si existe y la regla más larga', () => {
    expect(robotsPermite(robots, '/feed/')).toBe(true);
    expect(robotsPermite(robots, '/rss.xml')).toBe(false);
    expect(robotsPermite(robots, '/privado/feed.xml', 'otro-bot')).toBe(true);
    expect(robotsPermite(robots, '/privado/x', 'otro-bot')).toBe(false);
    expect(robotsPermite('', '/cualquiera')).toBe(true);
    expect(robotsPermite('User-agent: *\nDisallow: /', '/feed')).toBe(false);
    expect(robotsPermite('User-agent: *\nDisallow: /*.xml$', '/feed.xml')).toBe(false);
  });
});

describe('entradas hostiles (CPU acotada, sin expresiones regulares con retroceso)', () => {
  it('comodines de robots: semántica RFC 9309 sin RegExp', () => {
    expect(casa('/a*b', '/axxb/c')).toBe(true);
    expect(casa('/a*b$', '/axxb')).toBe(true);
    expect(casa('/a*b$', '/axxbc')).toBe(false);
    expect(casa('/*.xml$', '/feed.xml')).toBe(true);
    expect(casa('/feed$', '/feed')).toBe(true);
    expect(casa('/feed$', '/feeds')).toBe(false);
    expect(casa('/x*y*z', '/x-z-y')).toBe(false);
    expect(casa(`/${'*a'.repeat(11)}`, '/aaaaaaaaaaaa')).toBe(false); // demasiados comodines: se ignora
  });

  it('robots.txt patológico termina y no bloquea por reglas ignoradas', () => {
    const regla = `Disallow: /${'*a'.repeat(10)}*b\n`;
    const robots = `User-agent: *\n${regla.repeat(2000)}Disallow: /${'x'.repeat(600)}\n`;
    expect(robotsPermite(robots, `/${'a'.repeat(5000)}`)).toBe(true);
  });

  it('feed de 1,5 MB con etiquetas sin cerrar se rechaza o se analiza sin explotar', () => {
    const sinCerrar = `<rss version="2.0"><channel>${'<item><title>x'.repeat(100_000)}</channel></rss>`;
    expect(sinCerrar.length).toBeGreaterThan(1_400_000);
    expect(analizarFeed(sinCerrar).elementos).toEqual([]);
    const muchosMenor = `<rss><channel><item><title>t</title><link>https://a.test/x</link><description>${'<'.repeat(1_500_000)}</description></item></channel></rss>`;
    expect(analizarFeed(muchosMenor).elementos).toEqual([]); // elemento > 64 KB: descartado
    const menorAcotado = `<rss><channel><item><title>t</title><link>https://a.test/x</link><description>${'<'.repeat(60_000)}</description></item></channel></rss>`;
    expect(analizarFeed(menorAcotado).elementos[0]?.descripcion).toBe('');
    const muchosFeed = `${'<feed '.repeat(200_000)}`;
    expect(() => analizarFeed(muchosFeed)).toThrow(ErrorFeed);
    expect(textoPlano(`<![CDATA[${'<!--'.repeat(100_000)}`)).toBe('');
  });
});

// --- Pipeline completo sobre D1/KV emulados ---------------------------------

const entorno = (cambios: Partial<EntornoNoticias> = {}): EntornoNoticias => ({
  DATOS_KV: env.DATOS_KV,
  REGISTRO_D1: env.REGISTRO_D1,
  MODO: 'local',
  RECOLECCION_HABILITADA: 'true',
  MAXIMO_LLAMADAS_DIA: '150',
  MAXIMO_ESCRITURAS_DIA: '250',
  MAXIMO_FUENTES_POR_CICLO: '6',
  ...cambios,
});
const sinRed = vi.fn<typeof fetch>(() => Promise.reject(new Error('la red no debe usarse en estas pruebas')));
const herramientas = { fetch: fetchConFixtures(sinRed, () => AHORA), esperar: () => Promise.resolve() };

async function crearFuente(id: string, ruta: string, estado: string, cambios: Record<string, unknown> = {}) {
  const f = {
    url_feed: `https://${HOST_FIXTURES}${ruta}`,
    categorias_json: '[]',
    uso_permitido: 'titular_enlace_resumen',
    es_ejemplo: 1,
    ...cambios,
  };
  await env.REGISTRO_D1.prepare(
    `INSERT INTO fuentes_noticias (id, nombre, editor, url_feed, url_sitio, formato, idioma, categorias_json, etiquetas_json, uso_permitido, permite_imagen,
     frecuencia_minutos, estado, es_ejemplo, actualizado_en) VALUES (?, ?, 'Ejemplo', ?, ?, 'auto', 'es', ?, '[]', ?, 0, 60, ?, ?, ?)`,
  )
    .bind(id, `Fuente ${id}`, f.url_feed, `https://${id}.maninhood.test/`, f.categorias_json, f.uso_permitido, estado, f.es_ejemplo, AHORA.toISOString())
    .run();
}

beforeEach(async () => {
  await env.REGISTRO_D1.exec(
    "DELETE FROM noticias_recopiladas; DELETE FROM ejecuciones_fuente; DELETE FROM ejecuciones; DELETE FROM incidencias; DELETE FROM fuentes_noticias WHERE id LIKE 'prueba-%'; " +
      // Las fuentes reales aprobadas por migración (p. ej. Asere) no participan en estas pruebas.
      "UPDATE fuentes_noticias SET estado = 'pendiente' WHERE es_ejemplo = 0 AND id NOT LIKE 'prueba-%';",
  );
  for (const s of ['portada', 'deportes', 'cuba']) await env.DATOS_KV.delete(`datos:1:noticias:${s}`);
  sinRed.mockClear();
});

describe('pipeline recopilar → construir → disponer', () => {
  it('publica en KV una edición válida solo con fuentes aprobadas, deduplicada y clasificada', async () => {
    await crearFuente('prueba-cuba', '/cuba.xml', 'aprobado', { categorias_json: '["cuba"]' });
    await crearFuente('prueba-deportes', '/deportes.xml', 'aprobado', { categorias_json: '["deportes"]' });
    await crearFuente('prueba-pendiente', '/feed.json', 'pendiente');

    const resumen = await recopilar(entorno(), AHORA, herramientas, { modo: 'ciclo' });
    expect(resumen.resultado).toBe('completada');
    expect(resumen.fuentes.map((f) => f.id).sort()).toEqual(['prueba-cuba', 'prueba-deportes']);
    expect(sinRed).not.toHaveBeenCalled();

    const portada = esquemaInstantaneaNoticias.parse(await env.DATOS_KV.get('datos:1:noticias:portada', 'json'));
    expect(portada.esFixture).toBe(true);
    // 3 de Cuba + 3 de deportes − 1 duplicado (el partido de Industriales).
    expect(portada.datos).toHaveLength(5);
    expect(portada.datos.some((n) => n.fuente.id === 'prueba-pendiente')).toBe(false);
    const industriales = portada.datos.filter((n) => n.titulo.includes('Industriales'));
    expect(industriales).toHaveLength(1);
    expect(industriales[0]?.fuente.id).toBe('prueba-cuba'); // publicó antes (hace 5 h frente a 4 h)
    expect(industriales[0]?.categorias).toContain('deportes');
    expect(industriales[0]?.etiquetas).toContain('beisbol');

    const deportes = esquemaInstantaneaNoticias.parse(await env.DATOS_KV.get('datos:1:noticias:deportes', 'json'));
    expect(deportes.datos.every((n) => n.categorias.includes('deportes'))).toBe(true);
    const apagones = portada.datos.find((n) => n.titulo.includes('apagones'));
    expect(apagones?.etiquetas).toContain('apagones');
    // Atribución: cada noticia lleva su fuente y la instantánea lista los medios.
    expect(portada.fuentes.map((f) => f.nombre).sort()).toEqual(['Fuente prueba-cuba', 'Fuente prueba-deportes']);

    const lecturas = await env.REGISTRO_D1.prepare('SELECT fuente_id, resultado, aceptados FROM ejecuciones_fuente ORDER BY fuente_id').all();
    expect(lecturas.results).toEqual([
      { fuente_id: 'prueba-cuba', resultado: 'correcta', aceptados: 3 },
      { fuente_id: 'prueba-deportes', resultado: 'correcta', aceptados: 3 },
    ]);
  });

  it('una fuente que falla no frena al resto y queda marcada como leída', async () => {
    await crearFuente('prueba-rota', '/cuba.xml', 'aprobado');
    await env.REGISTRO_D1.prepare("UPDATE fuentes_noticias SET url_feed = 'https://rota.maninhood.test/feed.xml' WHERE id = 'prueba-rota'").run();
    await crearFuente('prueba-deportes', '/deportes.xml', 'aprobado');
    const conFallo: typeof fetch = async (entrada, init) =>
      String(entrada instanceof Request ? entrada.url : entrada).includes('rota.maninhood.test') ? Promise.reject(new Error('conexión reiniciada')) : herramientas.fetch(entrada, init);
    const resumen = await recopilar(entorno(), AHORA, { fetch: conFallo, esperar: () => Promise.resolve() }, { modo: 'ciclo' });
    expect(Object.fromEntries(resumen.fuentes.map((f) => [f.id, f.resultado]))).toEqual({ 'prueba-rota': 'error', 'prueba-deportes': 'correcta' });
    expect(await env.DATOS_KV.get('datos:1:noticias:portada')).not.toBeNull();
    const rota = await env.REGISTRO_D1.prepare("SELECT ultima_lectura_en FROM fuentes_noticias WHERE id = 'prueba-rota'").first();
    expect(rota).toEqual({ ultima_lectura_en: AHORA.toISOString() });
  });

  it('una fuente no aprobada nunca se lee ni se publica', async () => {
    await crearFuente('prueba-pendiente', '/cuba.xml', 'pendiente');
    await crearFuente('prueba-rechazada', '/deportes.xml', 'rechazado');
    const resumen = await recopilar(entorno(), AHORA, herramientas, { modo: 'ciclo' });
    expect(resumen).toMatchObject({ resultado: 'omitida' });
    expect(await env.DATOS_KV.get('datos:1:noticias:portada')).toBeNull();
    expect((await recopilar(entorno(), AHORA, herramientas, { modo: 'manual', fuenteId: 'prueba-pendiente' })).motivo).toBe('la fuente no existe o no está aprobada');
  });

  it('las fuentes de ejemplo no funcionan fuera de local', async () => {
    await crearFuente('prueba-cuba', '/cuba.xml', 'aprobado');
    expect((await recopilar(entorno({ MODO: 'staging' }), AHORA, herramientas, { modo: 'ciclo' })).motivo).toBe('ninguna fuente aprobada le toca');
  });

  it('interruptor global apagado → no lee nada', async () => {
    await crearFuente('prueba-cuba', '/cuba.xml', 'aprobado');
    expect((await recopilar(entorno({ RECOLECCION_HABILITADA: 'false' }), AHORA, herramientas, { modo: 'ciclo' })).resultado).toBe('omitida');
  });

  it('respeta robots.txt: si lo prohíbe, no lee el feed y lo registra', async () => {
    await crearFuente('prueba-cuba', '/cuba.xml', 'aprobado');
    const bloqueante: typeof fetch = async (entrada) =>
      String(entrada instanceof Request ? entrada.url : entrada).endsWith('/robots.txt')
        ? new Response('User-agent: *\nDisallow: /', { headers: { 'Content-Type': 'text/plain' } })
        : new Response('no debería pedirse', { status: 500 });
    const espia = vi.fn(bloqueante);
    const resumen = await recopilar(entorno(), AHORA, { fetch: espia }, { modo: 'ciclo' });
    expect(resumen.fuentes[0]?.resultado).toBe('bloqueada_robots');
    expect(espia).toHaveBeenCalledTimes(1);
    const fila = await env.REGISTRO_D1.prepare("SELECT robots FROM fuentes_noticias WHERE id = 'prueba-cuba'").first();
    expect(fila).toEqual({ robots: 'bloqueado' });
  });

  it('lectura condicional: envía ETag y un 304 no reescribe nada', async () => {
    await crearFuente('prueba-cuba', '/cuba.xml', 'aprobado');
    const cabeceras: (string | null)[] = [];
    const conEtag: typeof fetch = async (entrada, init) => {
      const url = String(entrada instanceof Request ? entrada.url : entrada);
      if (url.endsWith('/robots.txt')) return new Response('', { status: 404 });
      cabeceras.push(new Headers(init?.headers).get('If-None-Match'));
      return cabeceras.length === 1 ? new Response(rss, { headers: { 'Content-Type': 'application/rss+xml', ETag: '"v1"' } }) : new Response(null, { status: 304 });
    };
    await recopilar(entorno(), AHORA, { fetch: conEtag }, { modo: 'ciclo' });
    const despues = new Date(AHORA.getTime() + 2 * 3_600_000);
    const segundo = await recopilar(entorno(), despues, { fetch: conEtag }, { modo: 'ciclo' });
    expect(cabeceras).toEqual([null, '"v1"']);
    expect(segundo.fuentes[0]?.resultado).toBe('sin_cambios');
    expect(segundo.escrituras).toBe(0);
  });

  it('probar fuente: lectura en seco con aceptados clasificados y rechazados, sin guardar ni publicar', async () => {
    await crearFuente('prueba-cuba', '/cuba.xml', 'pendiente', { categorias_json: '["cuba"]' });
    const r = await probarFuente(entorno(), 'prueba-cuba', AHORA, herramientas);
    expect(r.estado).toBe(200);
    const datos = (r.cuerpo as { datos: { resultado: string; robots: string; aceptados: { categorias: string[] }[]; rechazados: unknown[] } }).datos;
    expect(datos).toMatchObject({ resultado: 'correcta', robots: 'permitido' });
    expect(datos.aceptados).toHaveLength(3);
    expect(datos.aceptados.every((a) => a.categorias.includes('cuba'))).toBe(true);
    expect(datos.rechazados).toHaveLength(3);
    const guardadas = await env.REGISTRO_D1.prepare('SELECT COUNT(*) AS n FROM noticias_recopiladas').first();
    expect(guardadas).toEqual({ n: 0 });
    expect(await env.DATOS_KV.get('datos:1:noticias:portada')).toBeNull();
  });

  it('vista previa sin fuentes aprobadas → 409 y sin escrituras', async () => {
    await env.REGISTRO_D1.exec("UPDATE fuentes_noticias SET estado = 'pendiente' WHERE estado = 'aprobado'");
    expect((await vistaPrevia(entorno(), AHORA)).estado).toBe(409);
  });
});
