import { env } from 'cloudflare:workers';
import { esquemaInstantaneaMarcadores, estadoEfectivoMarcador, type InstantaneaMarcadores } from '@maninhood/contratos';
import { beforeEach, describe, expect, it } from 'vitest';
import bl1 from '../../../pruebas/fixtures/marcadores/openligadb-bl1-jornada-14.json';
import pl from '../../../pruebas/fixtures/marcadores/openligadb-pl-jornada-16.json';
import { ejecutarColector, type EntornoColectores } from '../src/colectores/ejecutor.js';
import { colectorMarcadores } from '../src/colectores/marcadores.js';
import { convertirBalldontlie } from '../src/colectores/marcadores/balldontlie.js';
import { convertirOpenLigaDb, rondaEnEspanol, convertirUltimoCambio } from '../src/colectores/marcadores/openligadb.js';

// Los JSON de OpenLigaDB son lecturas REALES del 21/12/2026 (recortadas). Las variantes «en juego», los datos de
// balldontlie y los partidos «Ejemplo» son SINTÉTICOS: existen solo para probar el comportamiento.
const AHORA = new Date('2026-12-21T12:00:00Z');
const mas = (minutos: number) => new Date(AHORA.getTime() + minutos * 60_000);
const clon = <T>(x: T): T => structuredClone(x);
const KV = 'datos:1:marcadores:partidos';
const OL = 'openligadb-marcadores';
const BDL = 'balldontlie-marcadores';
const entorno = (cambios: Record<string, string> = {}): EntornoColectores => ({ ...env, MODO: 'staging', RECOLECCION_HABILITADA: 'true', MAXIMO_LLAMADAS_DIA: '150', MAXIMO_ESCRITURAS_DIA: '250', ...cambios });

type PartidoOl = (typeof bl1)[number];
const sintetico = (cambios: Record<string, unknown>): PartidoOl => ({ ...clon(bl1[0]), ...cambios }) as PartidoOl;

describe('OpenLigaDB: conversión (función pura)', () => {
  it('lecturas reales: marcador final = resultado tras 90 min, no el del descanso; jornada y último cambio', () => {
    const r = convertirOpenLigaDb(bl1, 'bundesliga', AHORA);
    expect(r.grupo).toBe('14');
    expect(r.ultimoCambio).toBe('2026-12-20T21:40:33.16');
    expect(r.partidos.map((p) => [p.id, p.marcador, p.estadoFuente])).toEqual([
      ['bundesliga-83273', { local: 2, visitante: 0 }, 'final'],
      ['bundesliga-83275', { local: 4, visitante: 1 }, 'final'],
      ['bundesliga-83280', { local: 2, visitante: 1 }, 'final'],
    ]);
    expect(r.partidos[0]).toMatchObject({ fase: 'Jornada 14', fechaHoraUtc: '2026-12-18T19:30:00Z', local: { nombre: 'FC Bayern München', abreviatura: 'Bayern' }, visitante: { nombre: 'SV Werder Bremen', abreviatura: 'Bremen' } });
    expect(JSON.stringify(r)).not.toContain('Logo');
  });

  it('las rondas se publican en español', () => {
    expect(['1.Spieltag', '16. Spieltag', 'Achtelfinale Hinspiele', 'Playoffs Rückspiel', 'Halbfinale', 'Finale', 'Gruppe A'].map(rondaEnEspanol)).toEqual(['Jornada 1', 'Jornada 16', 'Octavos de final (ida)', 'Eliminatoria previa (vuelta)', 'Semifinales', 'Final', 'Gruppe A']);
  });

  it('partidos pasados sin resultado (Premier League real): sin marcador, nunca 0-0, y no se dan por terminados', () => {
    const { partidos } = convertirOpenLigaDb(pl, 'premier-league', AHORA);
    const pasado = partidos.find((p) => p.id === 'premier-league-86685');
    expect(pasado).toMatchObject({ marcador: null, estadoFuente: 'pendiente' });
    const futuro = partidos.find((p) => p.id === 'premier-league-86683');
    expect(pasado && estadoEfectivoMarcador(pasado, AHORA.getTime())).toBe('sin_resultado');
    expect(futuro && estadoEfectivoMarcador(futuro, AHORA.getTime())).toBe('programado');
    expect(partidos.find((p) => p.id === 'premier-league-86681')?.marcador).toEqual({ local: 1, visitante: 4 });
  });

  it('en juego: el marcador es el del último gol; sin goles es desconocido, no 0-0; sin empezar nunca lleva marcador', () => {
    const iniciado = { matchDateTimeUTC: '2026-12-21T11:00:00Z', matchIsFinished: false, matchResults: [] };
    const goles = [{ goalID: 1, scoreTeam1: 1, scoreTeam2: 0 }, { goalID: 3, scoreTeam1: 1, scoreTeam2: 1 }, { goalID: 2, scoreTeam1: 1, scoreTeam2: 1 }];
    expect(convertirOpenLigaDb([sintetico({ ...iniciado, goals: goles })], 'bundesliga', AHORA).partidos[0]?.marcador).toEqual({ local: 1, visitante: 1 });
    expect(convertirOpenLigaDb([sintetico({ ...iniciado, goals: [] })], 'bundesliga', AHORA).partidos[0]?.marcador).toBeNull();
    const futuro = { matchDateTimeUTC: '2026-12-21T20:00:00Z', matchIsFinished: false, matchResults: [{ resultOrderID: 1, resultName: 'Endergebnis', resultTypeKind: 'After90Minutes', pointsTeam1: 3, pointsTeam2: 3 }], goals: [] };
    expect(convertirOpenLigaDb([sintetico(futuro)], 'bundesliga', AHORA).partidos[0]?.marcador).toBeNull();
  });

  it('terminado sin resultado final (solo descanso) → null; los penales no cuentan como marcador', () => {
    const descanso = { matchResults: [{ resultOrderID: 1, resultName: 'Halbzeit', resultTypeKind: 'HalfTime', pointsTeam1: 1, pointsTeam2: 0 }], goals: [] };
    expect(convertirOpenLigaDb([sintetico(descanso)], 'bundesliga', AHORA).partidos[0]).toMatchObject({ marcador: null, estadoFuente: 'final' });
    const penales = { matchResults: [
      { resultOrderID: 2, resultName: 'Endergebnis', resultTypeKind: 'After90Minutes', pointsTeam1: 1, pointsTeam2: 1 },
      { resultOrderID: 3, resultName: 'Elfmeterschießen', resultTypeKind: 'PenaltyShootout', pointsTeam1: 5, pointsTeam2: 4 },
    ] };
    expect(convertirOpenLigaDb([sintetico(penales)], 'bundesliga', AHORA).partidos[0]?.marcador).toEqual({ local: 1, visitante: 1 });
  });

  it('formas inesperadas: un partido torcido se descarta; si todos lo son, error', () => {
    const roto = { matchID: 'x' };
    const r = convertirOpenLigaDb([...clon(bl1), roto], 'bundesliga', AHORA);
    expect(r.partidos).toHaveLength(3);
    expect(r.descartados).toBe(1);
    expect(() => convertirOpenLigaDb([roto], 'bundesliga', AHORA)).toThrow('ningún partido');
    expect(() => convertirOpenLigaDb({ error: 'x' }, 'bundesliga', AHORA)).toThrow('formato inesperado');
    expect(() => convertirOpenLigaDb([], 'bundesliga', AHORA)).toThrow('formato inesperado');
    expect(() => convertirUltimoCambio({ a: 1 })).toThrow();
  });
});

describe('balldontlie: conversión (fixtures sintéticos según la documentación)', () => {
  const equipo = (n: string, a: string) => ({ id: 1, full_name: n, abbreviation: a });
  const juego = (cambios: Record<string, unknown>) => ({ id: 10, datetime: '2026-12-21T01:00:00.000Z', status_state: 'final', period: 4, postseason: false, home_team: equipo('Ejemplo Alfa', 'EAL'), visitor_team: equipo('Ejemplo Beta', 'EBE'), home_team_score: 110, visitor_team_score: 104, ...cambios });

  it('final y en curso con marcador; programado con 0 de la fuente → null; aplazado → null', () => {
    const { partidos } = convertirBalldontlie({ data: [juego({}), juego({ id: 11, status_state: 'in_progress', home_team_score: 40, visitor_team_score: 38 }), juego({ id: 12, status_state: 'scheduled', home_team_score: 0, visitor_team_score: 0, period: 0 }), juego({ id: 13, status_state: 'postponed', home_team_score: 0, visitor_team_score: 0 })], meta: { next_cursor: null } }, 'nba', AHORA);
    expect(partidos.map((p) => [p.id, p.estadoFuente, p.marcador])).toEqual([
      ['nba-10', 'final', { local: 110, visitante: 104 }],
      ['nba-11', 'en_juego', { local: 40, visitante: 38 }],
      ['nba-12', 'pendiente', null],
      ['nba-13', 'aplazado', null],
    ]);
    expect(partidos[0]).toMatchObject({ fechaHoraUtc: '2026-12-21T01:00:00Z', local: { nombre: 'Ejemplo Alfa', abreviatura: 'EAL' } });
  });

  it('en curso con 0-0 y sin periodo: la fuente aún no cuenta → null', () => {
    const { partidos } = convertirBalldontlie({ data: [juego({ status_state: 'in_progress', home_team_score: 0, visitor_team_score: 0, period: 0 })] }, 'nba', AHORA);
    expect(partidos[0]?.marcador).toBeNull();
  });

  it('MLB lee carreras de home_team_data/away_team_data; NFL añade la semana', () => {
    const mlb = { id: 7, date: '2026-07-04T17:05:00.000Z', status_state: 'final', season_type: 'regular', home_team: { display_name: 'Ejemplo Tigres', abbreviation: 'ETI' }, away_team: { display_name: 'Ejemplo Osos', abbreviation: 'EOS' }, home_team_data: { runs: 5 }, away_team_data: { runs: 3 } };
    expect(convertirBalldontlie({ data: [mlb] }, 'mlb', AHORA).partidos[0]).toMatchObject({ id: 'mlb-7', marcador: { local: 5, visitante: 3 }, visitante: { nombre: 'Ejemplo Osos' } });
    expect(convertirBalldontlie({ data: [juego({ id: 9, week: 16, status_state: 'scheduled', home_team_score: null, visitor_team_score: null })] }, 'nfl', AHORA).partidos[0]).toMatchObject({ id: 'nfl-9', fase: 'Semana 16', marcador: null });
  });

  it('forma inesperada → error; página incompleta se avisa', () => {
    expect(() => convertirBalldontlie({ data: [{ id: 'x' }] }, 'nba', AHORA)).toThrow('ningún juego');
    expect(() => convertirBalldontlie([], 'nba', AHORA)).toThrow('formato inesperado');
    expect(convertirBalldontlie({ data: [juego({})], meta: { next_cursor: 99 } }, 'nba', AHORA).paginaIncompleta).toBe(true);
  });
});

/** Red falsa: OpenLigaDB (fixtures reales), balldontlie (sintético), robots.txt y cuenta de peticiones. */
function red(opciones: { token?: string; jornada?: (codigo: string) => unknown; bdl?: unknown; estadoOl?: number } = {}) {
  const peticiones: { url: URL; cabeceras: Headers }[] = [];
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  const falso: typeof fetch = async (entrada, init) => {
    const url = new URL(String(entrada instanceof Request ? entrada.url : entrada));
    peticiones.push({ url, cabeceras: new Headers(init?.headers) });
    if (url.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow:\n', { headers: { 'Content-Type': 'text/plain' } });
    if (opciones.estadoOl && url.hostname === 'api.openligadb.de') return new Response('no', { status: opciones.estadoOl });
    if (url.hostname === 'api.openligadb.de') return url.pathname.startsWith('/getlastchangedate/') ? json(opciones.token ?? '2026-12-20T21:40:33.16') : json(opciones.jornada?.(url.pathname.split('/').at(-1) ?? '') ?? bl1);
    if (url.hostname === 'api.balldontlie.io') return json(opciones.bdl ?? { data: [], meta: { next_cursor: null } });
    return new Response('no', { status: 404 });
  };
  const lecturas = (host: string) => peticiones.filter((p) => p.url.hostname === host && p.url.pathname !== '/robots.txt');
  return { fetch: falso, esperar: async () => undefined, peticiones, lecturas };
}
const poner = (id: string, estado: string) => env.REGISTRO_D1.exec(`UPDATE fuentes_servicio SET estado = '${estado}', es_ejemplo = 0, lecturas_json = '{}', robots = 'sin_comprobar', robots_comprobado_en = NULL WHERE id = '${id}'`);
const publicada = async () => esquemaInstantaneaMarcadores.parse(await env.DATOS_KV.get(KV, 'json'));
const guardar = (i: InstantaneaMarcadores) => env.DATOS_KV.put(KV, JSON.stringify(i));

beforeEach(async () => {
  await env.DATOS_KV.delete(KV);
  await env.REGISTRO_D1.exec('DELETE FROM ejecuciones; DELETE FROM ejecuciones_fuente; DELETE FROM incidencias;');
  await poner(OL, 'aprobado');
  await poner(BDL, 'pendiente');
});

describe('marcadores: migración y retirada', () => {
  it('la migración 0050 deja ambas fuentes pendientes con su licencia y términos, y retira «deportes»', async () => {
    const filas = await env.REGISTRO_D1.prepare("SELECT id, estado, url_terminos, atribucion, notas_terminos FROM fuentes_servicio WHERE servicio_id = 'marcadores' ORDER BY id").all<{ id: string; url_terminos: string; atribucion: string; notas_terminos: string }>();
    expect(filas.results.map((f) => f.id)).toEqual([BDL, OL]);
    expect(filas.results.find((f) => f.id === OL)).toMatchObject({ atribucion: 'Datos de OpenLigaDB (www.openligadb.de), licenciados bajo ODbL 1.0', url_terminos: 'https://www.openligadb.de/nutzungsbedingungen' });
    expect(filas.results.find((f) => f.id === OL)?.notas_terminos).toContain('ODbL 1.0');
    expect(await env.REGISTRO_D1.prepare("SELECT COUNT(*) AS n FROM fichas_servicio WHERE id = 'deportes'").first()).toEqual({ n: 0 });
  });

  it.each(['pendiente', 'pausado', 'rechazado'])('con OpenLigaDB «%s» no hay ni una petición', async (estado) => {
    await poner(OL, estado);
    const r = red();
    for (const modo of ['ciclo', 'manual'] as const) expect(await ejecutarColector(entorno(), colectorMarcadores, AHORA, r, { modo })).toMatchObject({ resultado: 'omitida', motivo: 'sin fuente aprobada' });
    expect(r.peticiones).toHaveLength(0);
  });
});

describe('marcadores: OpenLigaDB → KV', () => {
  it('primera pasada: robots.txt y 3 ligas (tope por pasada), una escritura, crédito ODbL y sin datos de balldontlie', async () => {
    const r = red();
    const resumen = await ejecutarColector(entorno(), colectorMarcadores, AHORA, r, { modo: 'ciclo' });
    expect(resumen).toMatchObject({ resultado: 'publicada', escrituras: 1, llamadas: 4 });
    expect(r.lecturas('api.openligadb.de').map((p) => p.url.pathname)).toHaveLength(3);
    expect(r.lecturas('api.openligadb.de')[0]?.url.pathname).toMatch(/^\/getmatchdata\/[A-Za-z0-9]+$/);
    expect(r.lecturas('api.balldontlie.io')).toHaveLength(0);
    const guardada = await publicada();
    expect(guardada.fuentes).toEqual([{ nombre: 'OpenLigaDB (fútbol europeo)', enlace: 'https://www.openligadb.de/', atribucion: 'Datos de OpenLigaDB (www.openligadb.de), licenciados bajo ODbL 1.0' }]);
    expect(guardada.esFixture).toBe(false);
    expect(guardada.datos.competiciones).toHaveLength(3);
    expect(guardada.datos.partidos).toHaveLength(9);
    expect(guardada.datos.competiciones[0]).toMatchObject({ grupo: '14', ultimoCambio: '2026-12-20T21:40:33.16' });
  });

  it('segunda pasada (15 min después): lee solo las 3 ligas que faltan; las ya leídas esperan 8 h', async () => {
    await ejecutarColector(entorno(), colectorMarcadores, AHORA, red(), { modo: 'ciclo' });
    const r = red();
    const resumen = await ejecutarColector(entorno(), colectorMarcadores, mas(15), r, { modo: 'ciclo' });
    expect(resumen.resultado).toBe('publicada');
    expect(r.lecturas('api.openligadb.de')).toHaveLength(3);
    const todas = (await publicada()).datos.competiciones.map((c) => c.id);
    expect(todas).toHaveLength(6);
    const tercera = red();
    await ejecutarColector(entorno(), colectorMarcadores, mas(30), tercera, { modo: 'ciclo' });
    expect(tercera.lecturas('api.openligadb.de')).toHaveLength(0);
  });

  it('en juego: getlastchangedate primero; si no cambió no descarga la jornada y solo gasta una llamada', async () => {
    const enJuego = (await ejecutarColector(entorno(), colectorMarcadores, AHORA, red(), { modo: 'ciclo' }), await publicada());
    // Un partido de «premier-league» (la primera liga que se atiende) empieza hace una hora y no ha terminado.
    const partidos = enJuego.datos.partidos.map((p) => (p.id === 'premier-league-83273' ? { ...p, fechaHoraUtc: '2026-12-21T11:00:00Z', estadoFuente: 'pendiente' as const, marcador: { local: 1, visitante: 0 } } : p));
    await guardar({ ...enJuego, datos: { ...enJuego.datos, partidos } });
    const r = red({ token: '2026-12-20T21:40:33.16' });
    const resumen = await ejecutarColector(entorno(), colectorMarcadores, mas(30), r, { modo: 'ciclo' });
    const paths = r.lecturas('api.openligadb.de').map((p) => p.url.pathname);
    expect(paths).toContain('/getlastchangedate/pl/2026/14');
    expect(paths.filter((p) => p.startsWith('/getmatchdata/pl'))).toHaveLength(0);
    expect(resumen.resultado).not.toBe('error');
  });

  it('en juego y con cambio: descarga la jornada y actualiza el marcador; el siguiente intento a los 5 min respeta los 15', async () => {
    await ejecutarColector(entorno(), colectorMarcadores, AHORA, red(), { modo: 'ciclo' });
    const previa = await publicada();
    const partidos = previa.datos.partidos.map((p) => (p.id === 'premier-league-83273' ? { ...p, fechaHoraUtc: '2026-12-21T11:00:00Z', estadoFuente: 'pendiente' as const, marcador: null } : p));
    await guardar({ ...previa, datos: { ...previa.datos, partidos } });
    const nueva = clon(bl1).map((m) => (m.matchID === 83273 ? { ...m, matchDateTimeUTC: '2026-12-21T11:00:00Z', matchIsFinished: false, matchResults: [], goals: [{ goalID: 9, scoreTeam1: 1, scoreTeam2: 0 }], lastUpdateDateTime: '2026-12-21T12:20:00.0' } : m));
    const r = red({ token: '2026-12-21T12:20:00.0', jornada: () => nueva });
    await ejecutarColector(entorno(), colectorMarcadores, mas(30), r, { modo: 'ciclo' });
    expect(r.lecturas('api.openligadb.de').map((p) => p.url.pathname.split('/')[1])).toEqual(expect.arrayContaining(['getlastchangedate', 'getmatchdata']));
    const guardada = await publicada();
    expect(guardada.datos.partidos.find((p) => p.id === 'premier-league-83273')).toMatchObject({ estadoFuente: 'pendiente', marcador: { local: 1, visitante: 0 } });
    expect(guardada.datos.competiciones.find((c) => c.id === 'premier-league')?.ultimoCambio).toBe('2026-12-21T12:20:00.0');
  });

  it('un error de una liga no tumba las demás ni borra lo anterior; si todas fallan, error y KV intacto', async () => {
    await ejecutarColector(entorno(), colectorMarcadores, AHORA, red(), { modo: 'ciclo' });
    const antes = await env.DATOS_KV.get(KV);
    const r = red({ estadoOl: 503 });
    const resumen = await ejecutarColector(entorno(), colectorMarcadores, mas(20), r, { modo: 'manual' });
    expect(resumen.resultado).toBe('error');
    expect(await env.DATOS_KV.get(KV)).toBe(antes);
  });

  it('presupuesto propio: se lee mientras quepan las llamadas de una liga, se avisa al agotarse y nunca se pasa', async () => {
    const r = red();
    const primera = await ejecutarColector(entorno({ MAXIMO_LLAMADAS_MARCADORES_DIA: '4' }), colectorMarcadores, AHORA, r, { modo: 'ciclo' });
    expect(r.peticiones).toHaveLength(2); // robots.txt + una liga; con 2 restantes no cabe otra
    expect(primera.avisos.join(' ')).toContain('Presupuesto diario de llamadas de marcadores agotado');
    const otra = red();
    const segunda = await ejecutarColector(entorno({ MAXIMO_LLAMADAS_MARCADORES_DIA: '4' }), colectorMarcadores, mas(15), otra, { modo: 'ciclo' });
    expect(otra.peticiones).toHaveLength(0);
    expect(segunda.avisos.join(' ')).toContain('Presupuesto diario de llamadas de marcadores agotado');
    const tercera = red();
    expect(await ejecutarColector(entorno({ MAXIMO_LLAMADAS_MARCADORES_DIA: '2' }), colectorMarcadores, mas(30), tercera, { modo: 'ciclo' })).toMatchObject({ resultado: 'omitida', motivo: 'presupuesto del servicio agotado' });
    expect(tercera.peticiones).toHaveLength(0);
  });
});

describe('marcadores: balldontlie', () => {
  const cartelera = { data: [{ id: 5, datetime: '2026-12-21T01:00:00.000Z', status_state: 'final', period: 4, postseason: false, home_team: { id: 1, full_name: 'Ejemplo Alfa', abbreviation: 'EAL' }, visitor_team: { id: 2, full_name: 'Ejemplo Beta', abbreviation: 'EBE' }, home_team_score: 101, visitor_team_score: 99 }], meta: { next_cursor: null } };

  it('aprobada pero sin CLAVE_BALLDONTLIE: se omite con aviso claro y no se hace ninguna petición a su API', async () => {
    await poner(BDL, 'aprobado');
    await poner(OL, 'pausado');
    const r = red();
    const resumen = await ejecutarColector(entorno(), colectorMarcadores, AHORA, r, { modo: 'ciclo' });
    expect(resumen.avisos.join(' ')).toContain('falta el secreto CLAVE_BALLDONTLIE');
    expect(r.peticiones.filter((p) => p.url.hostname === 'api.balldontlie.io')).toHaveLength(0);
    expect(await env.DATOS_KV.get(KV)).toBeNull();
  });

  it('con clave: Authorization, ventana de 3 días y per_page; guarda NBA/MLB/NFL y convive con OpenLigaDB', async () => {
    await poner(BDL, 'aprobado');
    const r = red({ bdl: cartelera });
    const clave = entorno({ CLAVE_BALLDONTLIE: 'clave-solo-para-pruebas' });
    // Las seis ligas de OpenLigaDB ocupan las dos primeras pasadas (3 por pasada); la tercera llega a balldontlie.
    await ejecutarColector(clave, colectorMarcadores, AHORA, r, { modo: 'ciclo' });
    await ejecutarColector(clave, colectorMarcadores, mas(15), r, { modo: 'ciclo' });
    expect(r.lecturas('api.balldontlie.io')).toHaveLength(0);
    const resumen = await ejecutarColector(clave, colectorMarcadores, mas(30), r, { modo: 'ciclo' });
    expect(resumen.resultado).toBe('publicada');
    const bdl = r.lecturas('api.balldontlie.io');
    expect(bdl).toHaveLength(3);
    expect(bdl[0]?.cabeceras.get('Authorization')).toBe('clave-solo-para-pruebas');
    expect(bdl[0]?.url.searchParams.getAll('dates[]')).toEqual(['2026-12-20', '2026-12-21', '2026-12-22']);
    expect(bdl[0]?.url.searchParams.get('per_page')).toBe('100');
    expect(bdl.map((p) => p.url.pathname)).toEqual(['/v1/games', '/mlb/v1/games', '/nfl/v1/games']);
    expect(JSON.stringify(resumen)).not.toContain('clave-solo-para-pruebas');
    const guardada = await publicada();
    expect(guardada.fuentes.map((f) => f.nombre).sort()).toEqual(['OpenLigaDB (fútbol europeo)', 'balldontlie (NBA, MLB y NFL)']);
    expect(guardada.datos.partidos.some((p) => p.competicion === 'nba' && p.marcador?.local === 101)).toBe(true);
  });
});
