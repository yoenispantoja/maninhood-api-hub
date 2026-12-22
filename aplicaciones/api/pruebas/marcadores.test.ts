import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';
import { esquemaDatosMarcadores, esquemaRespuestaExito, type InstantaneaMarcadores, type Partido } from '@maninhood/contratos';
import { activarServicio, appCon, crearAplicacion, pedir } from './ayudantes.js';

// Todos los datos de este archivo son SINTÉTICOS (equipos «Ejemplo»): existen solo para probar el contrato.
// Reloj fijo: 21/12/2026 18:00 UTC (13:00 en Cuba, lejos de la medianoche).
const AHORA = new Date('2026-12-21T18:00:00Z');
const app = appCon({ reloj: { ahora: () => AHORA } });
const hace = (minutos: number) => new Date(AHORA.getTime() - minutos * 60_000).toISOString().replace('.000Z', 'Z');
const equipo = (nombre: string, abreviatura: string | null = null) => ({ nombre, abreviatura });

const partido = (id: string, resto: Partial<Partido> = {}): Partido => ({
  id,
  competicion: 'bundesliga',
  fase: '14. Spieltag',
  fechaHoraUtc: hace(-180),
  local: equipo('Ejemplo A'),
  visitante: equipo('Ejemplo B'),
  marcador: null,
  estadoFuente: 'pendiente',
  actualizadoFuente: hace(30),
  ...resto,
});

const PARTIDOS: Partido[] = [
  partido('bundesliga-1', { fechaHoraUtc: hace(60), marcador: { local: 1, visitante: 0 }, local: equipo('Ejemplo Bayern', 'EBA') }), // en juego
  partido('bundesliga-2', { fechaHoraUtc: hace(26 * 60), marcador: { local: 2, visitante: 1 }, estadoFuente: 'final' }), // final de ayer
  partido('premier-league-3', { competicion: 'premier-league', fechaHoraUtc: hace(-3 * 24 * 60) }), // programado en 3 días
  partido('premier-league-4', { competicion: 'premier-league', fechaHoraUtc: hace(30 * 60) }), // pasó y la fuente no da resultado
  partido('premier-league-5', { competicion: 'premier-league', fechaHoraUtc: hace(-120), local: equipo('Ejemplo C') }), // programado hoy
  partido('nba-6', { competicion: 'nba', fechaHoraUtc: hace(3 * 24 * 60), marcador: { local: 101, visitante: 99 }, estadoFuente: 'final', local: equipo('Ejemplo Lakers', 'ELA') }),
  partido('bundesliga-7', { fechaHoraUtc: hace(-2 * 24 * 60), estadoFuente: 'aplazado' }),
];

function instantanea(partidos: Partido[] = PARTIDOS, verificadoHace = 20, cambios: Partial<InstantaneaMarcadores> = {}): InstantaneaMarcadores {
  return {
    version: 1,
    servicio: 'marcadores',
    segmento: 'partidos',
    versionDatos: 'marcadores-prueba',
    fechaActualizacion: hace(verificadoHace),
    fechaCaducidad: new Date(AHORA.getTime() + 11 * 3_600_000).toISOString(),
    fechaLimite: new Date(AHORA.getTime() + 60 * 3_600_000).toISOString(),
    esFixture: false,
    fuentes: [
      { nombre: 'OpenLigaDB', enlace: 'https://www.openligadb.de/', atribucion: 'Datos de OpenLigaDB (www.openligadb.de), licenciados bajo ODbL 1.0' },
      { nombre: 'balldontlie', enlace: 'https://www.balldontlie.io/', atribucion: 'Datos de balldontlie (www.balldontlie.io)' },
    ],
    datos: {
      competiciones: ['bundesliga', 'premier-league', 'nba'].map((id) => ({ id: id as 'nba', verificadoEn: hace(verificadoHace), grupo: null, ultimoCambio: null })),
      partidos,
    },
    ...cambios,
  };
}
const guardar = (i: InstantaneaMarcadores) => env.DATOS_KV.put('datos:1:marcadores:partidos', JSON.stringify(i));

interface Cuerpo {
  datos: { id: string; estado: string; marcador: { local: number; visitante: number } | null; deporte?: string }[];
  metadatos: { advertencias: string[]; desactualizado: boolean; cobertura: { id: string; estado: string }[]; paginacion: { hayMas: boolean }; fuentes: unknown[] };
}
let clave = '';
const consultar = async (consulta = '') => (await pedir(`/v1/marcadores${consulta}`, { clave, aplicacion: app })).json<Cuerpo>();
const ids = async (consulta = '') => (await consultar(consulta)).datos.map((d) => d.id);

beforeAll(async () => {
  ({ clave } = await crearAplicacion({ limiteDiario: 5000, limiteMinuto: 1000, servicios: ['marcadores'] }));
  await guardar(instantanea());
});

describe('/v1/marcadores', () => {
  it('publicado desde 0055 (fuente aprobada por Yoenis el 22/12/2026)', async () => {
    await activarServicio('marcadores');
    expect((await pedir('/v1/marcadores', { clave, aplicacion: app })).status).toBe(200);
  });

  it('sin parámetros: primero lo que se juega, luego lo de hoy y luego los últimos resultados; sin calendario futuro', async () => {
    const r = await pedir('/v1/marcadores', { clave, aplicacion: app });
    expect(r.status).toBe(200);
    esquemaRespuestaExito(esquemaDatosMarcadores).parse(await r.clone().json());
    expect(await ids()).toEqual(['bundesliga-1', 'premier-league-5', 'bundesliga-2', 'premier-league-4', 'nba-6']);
  });

  it('el estado se deduce de la hora y del indicador de la fuente; el marcador desconocido es null, nunca 0-0', async () => {
    const { datos } = await consultar('?estado=sin_resultado');
    expect(datos).toEqual([expect.objectContaining({ id: 'premier-league-4', estado: 'sin_resultado', marcador: null })]);
    expect((await consultar('?estado=programado')).datos.map((d) => [d.id, d.marcador])).toEqual([['premier-league-5', null], ['premier-league-3', null]]);
    const enJuego = await consultar('?estado=en_juego');
    expect(enJuego.datos).toEqual([expect.objectContaining({ id: 'bundesliga-1', marcador: { local: 1, visitante: 0 } })]);
    expect((await consultar('?estado=aplazado')).datos).toEqual([expect.objectContaining({ id: 'bundesliga-7', marcador: null })]);
  });

  it('fecha y ventana usan el día de Cuba; final va de lo más reciente a lo más antiguo', async () => {
    expect(await ids('?fecha=2026-12-20')).toEqual(['premier-league-4', 'bundesliga-2']);
    expect(await ids('?desde=2026-12-18&hasta=2026-12-20&estado=final')).toEqual(['bundesliga-2', 'nba-6']);
    expect(await ids('?estado=final')).toEqual(['bundesliga-2', 'nba-6']);
  });

  it('filtra por deporte, competición y equipo (sin acentos ni mayúsculas, o por abreviatura)', async () => {
    expect(await ids('?deporte=baloncesto')).toEqual(['nba-6']);
    expect(await ids('?competicion=premier-league&estado=programado')).toEqual(['premier-league-5', 'premier-league-3']);
    expect(await ids('?equipo=BAYERN')).toEqual(['bundesliga-1']);
    expect(await ids('?equipo=ela')).toEqual(['nba-6']);
  });

  it('metadatos: cobertura por competición, créditos, licencia ODbL y aviso de no ser tiempo real', async () => {
    const { metadatos } = await consultar('?deporte=futbol');
    expect(metadatos.cobertura.map((c) => [c.id, c.estado])).toEqual([
      ['premier-league', 'al_dia'],
      ['champions-league', 'sin_datos'],
      ['europa-league', 'sin_datos'],
      ['conference-league', 'sin_datos'],
      ['bundesliga', 'al_dia'],
      ['eredivisie', 'sin_datos'],
    ]);
    const texto = metadatos.advertencias.join('\n');
    expect(texto).toContain('Datos de OpenLigaDB (www.openligadb.de), licenciados bajo ODbL 1.0');
    expect(texto).toContain('ODbL 1.0 (compartir igual)');
    expect(texto).toContain('no son tiempo real ni resultados oficiales');
    expect(texto).toContain('Champions League: sin datos disponibles ahora');
    expect(texto).toContain('sin_resultado');
  });

  it('una competición con partido en juego sin verificar hace más de una hora se declara desactualizada', async () => {
    await guardar(instantanea(PARTIDOS, 90));
    const { metadatos } = await consultar('?competicion=bundesliga');
    expect(metadatos.cobertura).toEqual([expect.objectContaining({ id: 'bundesliga', estado: 'desactualizada' })]);
    expect(metadatos.desactualizado).toBe(true);
    expect(metadatos.advertencias.join(' ')).toContain('datos desactualizados');
    expect((await consultar('?competicion=nba')).metadatos.cobertura).toEqual([expect.objectContaining({ id: 'nba', estado: 'al_dia' })]);
    await guardar(instantanea());
  });

  it('paginación y campos', async () => {
    const r = await consultar('?cantidad=2&pagina=1&campos=marcador');
    expect(r.datos.map((d) => Object.keys(d).sort())).toEqual([['estado', 'id', 'marcador'], ['estado', 'id', 'marcador']]);
    expect(r.metadatos.paginacion.hayMas).toBe(true);
  });

  it.each([
    ['?fecha=2026-02-30', 400, 'PARAMETRO_NO_VALIDO'],
    ['?fecha=2026-12-20&desde=2026-12-19', 422, 'FECHA_NO_ADMITIDA'],
    ['?hasta=2026-12-20', 422, 'FECHA_NO_ADMITIDA'],
    ['?desde=2026-12-21&hasta=2026-12-20', 422, 'FECHA_NO_ADMITIDA'],
    ['?desde=2026-12-01&hasta=2026-12-21', 422, 'FECHA_NO_ADMITIDA'],
    ['?deporte=cricket', 400, 'PARAMETRO_NO_VALIDO'],
    ['?competicion=liga-inventada', 400, 'PARAMETRO_NO_VALIDO'],
    ['?equipo=ab', 400, 'PARAMETRO_NO_VALIDO'],
    ['?liga=pl', 400, 'PARAMETRO_NO_VALIDO'],
  ])('%s → %i %s', async (consulta, estado, codigo) => {
    const r = await pedir(`/v1/marcadores${consulta}`, { clave, aplicacion: app });
    expect(r.status).toBe(estado);
    expect(await r.json()).toMatchObject({ error: { codigo } });
  });

  it('sin instantánea o con una vencida del todo: 503 DATOS_NO_DISPONIBLES, y la cuota se cuenta antes de leer', async () => {
    const restante = async () => Number((await pedir('/v1/marcadores', { clave, aplicacion: app })).headers.get('X-Cuota-Restante'));
    const antes = await restante();
    await env.DATOS_KV.delete('datos:1:marcadores:partidos');
    const r = await pedir('/v1/marcadores', { clave, aplicacion: app });
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ error: { codigo: 'DATOS_NO_DISPONIBLES' } });
    expect(Number(r.headers.get('X-Cuota-Restante'))).toBe(antes - 1);
    await guardar(instantanea(PARTIDOS, 20, { fechaLimite: hace(1) }));
    expect((await pedir('/v1/marcadores', { clave, aplicacion: app })).status).toBe(503);
    await env.DATOS_KV.put('datos:1:marcadores:partidos', '{"roto":true}');
    expect((await pedir('/v1/marcadores', { clave, aplicacion: app })).status).toBe(503);
  });
});
