import { competicionesMarcadores, type CompeticionMarcadores, type Partido } from '@maninhood/contratos';
import { z } from 'zod';
import { ErrorDatos } from '../tipos.js';

/**
 * Conversión de OpenLigaDB (datos voluntarios, no confiables) a partidos del contrato. Se pide siempre una
 * jornada (`getmatchdata/{liga}`: la vigente), nunca la temporada entera (250 KB–1 MB: demasiada CPU).
 *
 * Reglas que no son obvias:
 * - OpenLigaDB no dice si un partido está en juego: solo `matchIsFinished`. «en juego» lo decide la API por la hora.
 * - Marcador final: el último resultado que no sea de medio tiempo ni de penales. Sin él, null (nunca 0-0).
 * - Marcador en curso: el del último gol registrado; sin goles es desconocido (null), no 0-0.
 * - Un partido que no ha empezado nunca lleva marcador, diga lo que diga la fuente.
 */

const esquemaEquipo = z.object({ teamName: z.string().max(200), shortName: z.string().max(100).nullish() });
const esquemaPartidoFuente = z.object({
  matchID: z.int().min(0),
  matchDateTimeUTC: z.string().max(40).nullish(),
  group: z.object({ groupName: z.string().max(100), groupOrderID: z.int() }).nullish(),
  team1: esquemaEquipo,
  team2: esquemaEquipo,
  lastUpdateDateTime: z.string().max(40).nullish(),
  matchIsFinished: z.boolean(),
  matchResults: z.array(z.object({ resultOrderID: z.int(), resultName: z.string().max(100).nullish(), resultTypeKind: z.string().max(60).nullish(), pointsTeam1: z.int(), pointsTeam2: z.int() })).max(12),
  goals: z.array(z.object({ goalID: z.int(), scoreTeam1: z.int(), scoreTeam2: z.int() })).max(40).nullish(),
});
const esquemaRespuesta = z.array(z.unknown()).min(1).max(40);

const NO_ES_FINAL = /half|halb|penal|elfmeter/i;
const puntos = (n: number) => n >= 0 && n <= 999;

function marcadorDe(p: z.infer<typeof esquemaPartidoFuente>, inicio: number | null, ahoraMs: number): Partido['marcador'] {
  // Sin empezar: el marcador de la fuente (si lo trae) no cuenta.
  if (!p.matchIsFinished && (inicio === null || inicio > ahoraMs)) return null;
  const finales = p.matchResults.filter((r) => !NO_ES_FINAL.test(`${r.resultTypeKind ?? ''} ${r.resultName ?? ''}`) && puntos(r.pointsTeam1) && puntos(r.pointsTeam2));
  const ultimoResultado = finales.sort((a, b) => b.resultOrderID - a.resultOrderID)[0];
  if (p.matchIsFinished) return ultimoResultado ? { local: ultimoResultado.pointsTeam1, visitante: ultimoResultado.pointsTeam2 } : null;
  const gol = [...(p.goals ?? [])].filter((g) => puntos(g.scoreTeam1) && puntos(g.scoreTeam2)).sort((a, b) => a.scoreTeam1 + a.scoreTeam2 - (b.scoreTeam1 + b.scoreTeam2) || a.goalID - b.goalID).at(-1);
  return gol ? { local: gol.scoreTeam1, visitante: gol.scoreTeam2 } : null;
}

const equipo = (e: z.infer<typeof esquemaEquipo>): Partido['local'] | null => {
  const nombre = e.teamName.trim() || e.shortName?.trim() || '';
  if (!nombre) return null;
  const corto = e.shortName?.trim() ?? '';
  return { nombre: nombre.slice(0, 80), abreviatura: corto && corto !== nombre && corto.length <= 12 ? corto : null };
};

export interface JornadaOpenLigaDb {
  partidos: Partido[];
  /** Orden de la jornada en la fuente (para consultar luego solo su fecha de último cambio). */
  grupo: string | null;
  /** Mayor `lastUpdateDateTime`: coincide con lo que devuelve getlastchangedate para la jornada. */
  ultimoCambio: string | null;
  descartados: number;
}

/** Función pura: respuesta de getmatchdata → partidos validados. Lanza ErrorDatos si la forma no es la esperada. */
const RONDAS: [RegExp, string][] = [
  [/^(\d+)\. ?Spieltag$/i, 'Jornada $1'],
  [/^Achtelfinale/i, 'Octavos de final'],
  [/^Viertelfinale/i, 'Cuartos de final'],
  [/^Halbfinale/i, 'Semifinales'],
  [/^Finale$/i, 'Final'],
  [/^Playoffs?/i, 'Eliminatoria previa'],
  [/ Hinspiele?$/i, ' (ida)'],
  [/ Rückspiele?$/i, ' (vuelta)'],
];
/** Nombre de la ronda en español; lo que no se reconoce se deja como lo escribe la fuente. */
export const rondaEnEspanol = (nombre: string) => RONDAS.reduce((texto, [patron, valor]) => texto.replace(patron, valor), nombre.trim());

export function convertirOpenLigaDb(bruto: unknown, competicion: CompeticionMarcadores, ahora: Date): JornadaOpenLigaDb {
  const lista = esquemaRespuesta.safeParse(bruto);
  if (!lista.success) throw new ErrorDatos('Respuesta de OpenLigaDB con formato inesperado.');
  const ahoraMs = ahora.getTime();
  const partidos: Partido[] = [];
  let grupo: string | null = null;
  let ultimoCambio: string | null = null;
  let descartados = 0;
  for (const crudo of lista.data) {
    const analizado = esquemaPartidoFuente.safeParse(crudo);
    const local = analizado.success ? equipo(analizado.data.team1) : null;
    const visitante = analizado.success ? equipo(analizado.data.team2) : null;
    if (!analizado.success || !local || !visitante) {
      descartados++;
      continue;
    }
    const p = analizado.data;
    const utc = p.matchDateTimeUTC && z.iso.datetime().safeParse(p.matchDateTimeUTC).success ? p.matchDateTimeUTC : null;
    const inicio = utc ? Date.parse(utc) : null;
    const actualizado = p.lastUpdateDateTime ?? null;
    if (actualizado && (ultimoCambio === null || actualizado > ultimoCambio)) ultimoCambio = actualizado;
    if (p.group && grupo === null) grupo = String(p.group.groupOrderID);
    const modificado = actualizado ? Date.parse(actualizado.endsWith('Z') ? actualizado : `${actualizado}Z`) : Number.NaN;
    partidos.push({
      id: `${competicion}-${p.matchID}`,
      competicion,
      fase: (p.group && rondaEnEspanol(p.group.groupName).slice(0, 40)) || null,
      fechaHoraUtc: utc,
      local,
      visitante,
      marcador: marcadorDe(p, inicio, ahoraMs),
      estadoFuente: p.matchIsFinished ? 'final' : 'pendiente',
      // La hora de la fuente no trae zona: es la de su servidor (UTC en la práctica); si no se entiende, se omite.
      actualizadoFuente: Number.isFinite(modificado) ? new Date(modificado).toISOString() : null,
    });
  }
  // Una forma inesperada de TODOS los elementos es un cambio de la fuente, no «sin partidos».
  if (partidos.length === 0) throw new ErrorDatos(`OpenLigaDB (${competicionesMarcadores[competicion].codigo}): ningún partido con la forma esperada.`);
  return { partidos, grupo, ultimoCambio, descartados };
}

/** getlastchangedate devuelve una cadena JSON con la fecha; cualquier otra cosa se rechaza. */
export function convertirUltimoCambio(bruto: unknown): string {
  const analizada = z.string().min(10).max(40).safeParse(bruto);
  if (!analizada.success) throw new ErrorDatos('Respuesta de getlastchangedate con formato inesperado.');
  return analizada.data;
}
