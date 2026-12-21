import {
  ANTIGUEDAD_MAXIMA_MARCADORES_HORAS,
  MAX_PARTIDOS,
  SEGMENTO_MARCADORES,
  VIGENCIA_MARCADORES_HORAS,
  competicionesMarcadores,
  esquemaInstantaneaMarcadores,
  estadoEfectivoMarcador,
  fuenteDeOrigenMarcadores,
  idsCompeticionesMarcadores,
  type CompeticionMarcadores,
  type DatosMarcadores,
  type Partido,
} from '@maninhood/contratos';
import { ErrorRed } from '../red.js';
import { convertirBalldontlie } from './marcadores/balldontlie.js';
import { convertirOpenLigaDb, convertirUltimoCambio } from './marcadores/openligadb.js';
import { ErrorDatos, type Colector, type ContextoColector, type FuenteColector, type SalidaInstantanea } from './tipos.js';

/**
 * Colector de /v1/marcadores: OpenLigaDB (fútbol europeo, sin clave) y balldontlie (NBA, MLB y NFL, con clave).
 * Todo en UNA instantánea (`partidos`): una escritura de KV por pasada que cambie algo, no una por liga.
 *
 * Ritmo (cron cada 15 min; el presupuesto propio manda, ver documentacion/fuentes/marcadores.md):
 * - Liga con partidos en juego (o a punto de empezar): se consulta cada ≥ 15 min. OpenLigaDB primero con
 *   getlastchangedate (barata) y solo descarga la jornada si cambió, como piden sus condiciones de uso.
 * - Resto: una descarga cada 8 h por liga, que también descubre el cambio de jornada.
 * Se atienden primero las ligas en juego y, con el presupuesto agotado, el resto espera: nunca se supera.
 */

const MINUTOS_EN_JUEGO = 15;
const MINUTOS_EN_REPOSO = 480;
/** Una liga pasa a «en juego» este rato antes del inicio, para recoger el arranque. */
const ANTICIPO_MS = 10 * 60_000;
/** Lecturas de liga por pasada: acota la CPU (10 ms en Free) aunque coincidan todas. La pasada manual (operador) admite más. */
const LIGAS_POR_PASADA = 3;
const LIGAS_POR_PASADA_MANUAL = 9;
const MAX_BYTES_OPENLIGADB = 262_144;
const MAX_BYTES_BALLDONTLIE = 262_144;
const DIA_MS = 86_400_000;
/** Se conservan partidos de esta ventana respecto a ahora: los últimos resultados y el calendario cercano. */
const CONSERVAR_ATRAS_MS = 7 * DIA_MS;
const CONSERVAR_ADELANTE_MS = 10 * DIA_MS;
/** La verificación se guarda redondeada: reescribir KV en cada pasada gastaría las 250 escrituras diarias. */
const CUBO_VERIFICACION_MS = 30 * 60_000;
const BASE_BALLDONTLIE: Record<string, string> = { nba: 'https://api.balldontlie.io/v1', mlb: 'https://api.balldontlie.io/mlb/v1', nfl: 'https://api.balldontlie.io/nfl/v1' };

const dia = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const cubo = (ms: number) => new Date(Math.floor(ms / CUBO_VERIFICACION_MS) * CUBO_VERIFICACION_MS).toISOString().replace('.000Z', 'Z');

type EstadoCompeticion = DatosMarcadores['competiciones'][number];

/** ¿Hay algo jugándose, o a punto de jugarse, en esta competición según lo ya guardado? */
function enJuego(partidos: readonly Partido[], id: CompeticionMarcadores, ahoraMs: number): boolean {
  return partidos.some((p) => {
    if (p.competicion !== id) return false;
    const estado = estadoEfectivoMarcador(p, ahoraMs);
    return estado === 'en_juego' || (estado === 'programado' && p.fechaHoraUtc !== null && Date.parse(p.fechaHoraUtc) - ahoraMs <= ANTICIPO_MS);
  });
}

const esAjustable = (error: unknown) => error instanceof ErrorDatos || error instanceof ErrorRed || (error instanceof Error && error.name === 'ErrorRobots');

interface Resultado {
  partidos: Partido[];
  estado: EstadoCompeticion;
  /** Qué partidos anteriores de la competición sustituye esta lectura. */
  reemplaza: (anterior: Partido) => boolean;
}

/** Una liga de OpenLigaDB: getlastchangedate si está en juego y ya se conoce su jornada; si no, descarga la jornada vigente. */
async function leerOpenLigaDb(contexto: ContextoColector, fuente: FuenteColector, id: CompeticionMarcadores, previo: EstadoCompeticion | undefined, vivo: boolean): Promise<Resultado | 'sin_cambios'> {
  const { codigo, temporada } = competicionesMarcadores[id];
  const ciclo = contexto.modo === 'ciclo';
  const ahoraMs = contexto.ahora.getTime();
  const base = new URL(fuente.url).origin;

  if (vivo && previo?.grupo && previo.ultimoCambio) {
    const cambio = await contexto.leer(fuente, new URL(`${base}/getlastchangedate/${codigo}/${temporada}/${previo.grupo}`), {
      clave: `cambio-${id}`,
      tipos: ['application/json'],
      maximoBytes: 512,
      minimoMinutos: MINUTOS_EN_JUEGO,
      condicional: ciclo,
    });
    if (cambio.estado === 'sin_cambios') return 'sin_cambios';
    let token: string;
    try {
      token = convertirUltimoCambio(JSON.parse(cambio.texto));
    } catch (error) {
      contexto.descartarLectura(fuente, `cambio-${id}`);
      throw error instanceof ErrorDatos ? error : new ErrorDatos('getlastchangedate no devolvió JSON.');
    }
    // Sin novedades: se confirma la verificación sin descargar nada ni gastar otra llamada.
    if (token === previo.ultimoCambio) return { partidos: [], estado: { ...previo, verificadoEn: cubo(ahoraMs) }, reemplaza: () => false };
  }

  const lectura = await contexto.leer(fuente, new URL(`${base}/getmatchdata/${codigo}`), {
    clave: `jornada-${id}`,
    tipos: ['application/json'],
    maximoBytes: MAX_BYTES_OPENLIGADB,
    minimoMinutos: vivo ? 5 : MINUTOS_EN_REPOSO,
    // En juego se llega aquí porque getlastchangedate cambió: hay que descargar de verdad.
    condicional: ciclo && !vivo,
  });
  if (lectura.estado === 'sin_cambios') return 'sin_cambios';
  let jornada;
  try {
    jornada = convertirOpenLigaDb(JSON.parse(lectura.texto), id, contexto.ahora);
  } catch (error) {
    contexto.descartarLectura(fuente, `jornada-${id}`);
    throw error instanceof SyntaxError ? new ErrorDatos('OpenLigaDB no devolvió JSON.') : error;
  }
  if (jornada.descartados > 0) contexto.avisar(`${competicionesMarcadores[id].nombre}: ${jornada.descartados} partido(s) con formato inesperado descartados.`);
  const fase = jornada.partidos[0]?.fase ?? null;
  return {
    partidos: jornada.partidos,
    estado: { id, verificadoEn: cubo(ahoraMs), grupo: jornada.grupo, ultimoCambio: jornada.ultimoCambio },
    reemplaza: (anterior) => fase !== null && anterior.fase === fase,
  };
}

/** Un deporte de balldontlie: ayer, hoy y mañana (UTC) en una sola petición. */
async function leerBalldontlie(contexto: ContextoColector, fuente: FuenteColector, id: CompeticionMarcadores, vivo: boolean, clave: string): Promise<Resultado | 'sin_cambios'> {
  const base = BASE_BALLDONTLIE[competicionesMarcadores[id].codigo];
  if (!base) throw new ErrorDatos(`Sin ruta de balldontlie para ${id}.`);
  const ahoraMs = contexto.ahora.getTime();
  const dias = [ahoraMs - DIA_MS, ahoraMs, ahoraMs + DIA_MS].map(dia);
  const destino = new URL(`${base}/games`);
  for (const d of dias) destino.searchParams.append('dates[]', d);
  destino.searchParams.set('per_page', '100');
  const lectura = await contexto.leer(fuente, destino, {
    clave: `juegos-${id}`,
    tipos: ['application/json'],
    maximoBytes: MAX_BYTES_BALLDONTLIE,
    cabeceras: { Authorization: clave, Accept: 'application/json' },
    minimoMinutos: vivo ? MINUTOS_EN_JUEGO : MINUTOS_EN_REPOSO,
    condicional: contexto.modo === 'ciclo',
  });
  if (lectura.estado === 'sin_cambios') return 'sin_cambios';
  let resultado;
  try {
    resultado = convertirBalldontlie(JSON.parse(lectura.texto), id, contexto.ahora);
  } catch (error) {
    contexto.descartarLectura(fuente, `juegos-${id}`);
    throw error instanceof SyntaxError ? new ErrorDatos('balldontlie no devolvió JSON.') : error;
  }
  if (resultado.paginaIncompleta) contexto.avisar(`${competicionesMarcadores[id].nombre}: hay más de 100 juegos en la ventana; solo se guardan los primeros.`);
  const nuevos = new Set(resultado.partidos.map((p) => p.id));
  return {
    partidos: resultado.partidos,
    estado: { id, verificadoEn: cubo(ahoraMs), grupo: null, ultimoCambio: null },
    // Lo que caía en la ventana y la fuente ya no devuelve (cancelado, corregido) se retira.
    reemplaza: (anterior) => !nuevos.has(anterior.id) && anterior.fechaHoraUtc !== null && dias.includes(anterior.fechaHoraUtc.slice(0, 10)),
  };
}

async function recopilar(contexto: ContextoColector): Promise<SalidaInstantanea[]> {
  const ahoraMs = contexto.ahora.getTime();
  const claveBdl = contexto.secreto('CLAVE_BALLDONTLIE');
  const fuenteOl = contexto.fuente(fuenteDeOrigenMarcadores.openligadb);
  const fuenteBdl = contexto.fuente(fuenteDeOrigenMarcadores.balldontlie);
  if (fuenteBdl && !claveBdl) {
    contexto.avisar('balldontlie omitida: falta el secreto CLAVE_BALLDONTLIE en el Worker de recolectores (wrangler secret put). NBA, MLB y NFL no se actualizan hasta configurarlo.');
  }
  const activa = (id: CompeticionMarcadores) => (competicionesMarcadores[id].origen === 'openligadb' ? fuenteOl !== undefined : fuenteBdl !== undefined && claveBdl !== undefined);
  const activas = idsCompeticionesMarcadores.filter(activa);
  if (activas.length === 0) return [];

  const previo = esquemaInstantaneaMarcadores.safeParse(await contexto.anterior(SEGMENTO_MARCADORES));
  const estados = new Map<CompeticionMarcadores, EstadoCompeticion>((previo.success ? previo.data.datos.competiciones : []).filter((c) => activa(c.id)).map((c) => [c.id, c]));
  let partidos: Partido[] = (previo.success ? previo.data.datos.partidos : []).filter((p) => activa(p.competicion));

  // Orden de atención: lo que se juega primero y, dentro de cada grupo, lo verificado hace más tiempo.
  const orden = activas
    .map((id) => ({ id, vivo: enJuego(partidos, id, ahoraMs), desde: Date.parse(estados.get(id)?.verificadoEn ?? '') || 0 }))
    .sort((a, b) => Number(b.vivo) - Number(a.vivo) || a.desde - b.desde);

  let cambios = false;
  let intentadas = 0;
  let fallos = 0;
  let ultimoError: unknown;
  let sinPresupuesto = false;
  for (const { id, vivo } of orden) {
    if (intentadas >= (contexto.modo === 'ciclo' ? LIGAS_POR_PASADA : LIGAS_POR_PASADA_MANUAL)) break;
    // OpenLigaDB en juego puede gastar 2 llamadas (getlastchangedate + jornada); más robots.txt la primera vez.
    if (contexto.llamadasRestantes() < 3) {
      sinPresupuesto = true;
      break;
    }
    const origen = competicionesMarcadores[id].origen;
    const fuente = origen === 'openligadb' ? fuenteOl : fuenteBdl;
    if (!fuente) continue;
    const antes = contexto.llamadasRestantes();
    try {
      const resultado = origen === 'openligadb' ? await leerOpenLigaDb(contexto, fuente, id, estados.get(id), vivo) : await leerBalldontlie(contexto, fuente, id, vivo, claveBdl as string);
      if (resultado === 'sin_cambios') {
        if (contexto.llamadasRestantes() < antes) intentadas++;
        continue;
      }
      intentadas++;
      estados.set(id, resultado.estado);
      if (resultado.partidos.length > 0) {
        const nuevos = new Set(resultado.partidos.map((p) => p.id));
        partidos = [...partidos.filter((p) => p.competicion !== id || (!nuevos.has(p.id) && !resultado.reemplaza(p))), ...resultado.partidos];
      }
      cambios = true;
    } catch (error) {
      if (!esAjustable(error)) throw error;
      intentadas++;
      fallos++;
      ultimoError = error;
      contexto.avisar(`${competicionesMarcadores[id].nombre}: ${(error as Error).message}. Se conserva lo anterior.`);
    }
  }
  if (sinPresupuesto) contexto.avisar('Presupuesto diario de llamadas de marcadores agotado: las ligas pendientes esperan a mañana (ver MAXIMO_LLAMADAS_MARCADORES_DIA).');
  if (!cambios) {
    if (fallos > 0 && fallos === intentadas) throw ultimoError;
    return [];
  }

  // Poda: solo la ventana útil y, si aún sobra, lo más antiguo.
  partidos = partidos
    .filter((p) => p.fechaHoraUtc === null || (Date.parse(p.fechaHoraUtc) >= ahoraMs - CONSERVAR_ATRAS_MS && Date.parse(p.fechaHoraUtc) <= ahoraMs + CONSERVAR_ADELANTE_MS))
    .sort((a, b) => (a.fechaHoraUtc ?? '9').localeCompare(b.fechaHoraUtc ?? '9') || a.id.localeCompare(b.id))
    .slice(-MAX_PARTIDOS);
  const competiciones = idsCompeticionesMarcadores.flatMap((id) => {
    const e = estados.get(id);
    return e ? [e] : [];
  });
  const fuentesUsadas = [...new Set(competiciones.map((c) => fuenteDeOrigenMarcadores[competicionesMarcadores[c.id].origen]))];
  const datos: DatosMarcadores = { competiciones, partidos };
  return [{ segmento: SEGMENTO_MARCADORES, datos, fechaActualizacion: competiciones.map((c) => c.verificadoEn).sort().at(-1) as string, fuentesUsadas }];
}

export const colectorMarcadores: Colector = {
  servicio: 'marcadores',
  // El cron (cada 15 min) lo despierta; las ligas que no toquen se saltan sin gastar llamadas.
  actualizacionMinutos: 10,
  vigenciaSegundos: VIGENCIA_MARCADORES_HORAS * 3600,
  antiguedadMaximaSegundos: ANTIGUEDAD_MAXIMA_MARCADORES_HORAS * 3600,
  respaldo: false,
  cronPropio: true,
  // Dentro de los 150 llamadas / 250 escrituras del proyecto (tiempo ≈ 126): ver documentacion/fuentes/marcadores.md.
  presupuestoDia: { llamadas: 24, escrituras: 40 },
  esquemaInstantanea: esquemaInstantaneaMarcadores,
  recopilar,
};
