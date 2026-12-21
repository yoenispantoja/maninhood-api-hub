import { competicionesMarcadores, type CompeticionMarcadores, type Partido } from '@maninhood/contratos';
import { z } from 'zod';
import { ErrorDatos } from '../tipos.js';

/**
 * Conversión de balldontlie (NBA, MLB y NFL; plan gratuito) a partidos del contrato.
 * ATENCIÓN: escrita contra la documentación publicada (docs.balldontlie.io, mlb./nfl.balldontlie.io) y probada
 * solo con fixtures; NO se ha contrastado con una respuesta real porque aún no hay clave (CLAVE_BALLDONTLIE).
 *
 * `status_state` es el campo que la propia documentación recomienda para el ciclo de vida. Los partidos
 * `scheduled` traen puntuación 0 en la fuente: eso es «sin jugar», no un 0-0, así que no se publica.
 */

const equipoNba = z.object({ full_name: z.string().max(100), abbreviation: z.string().max(10).nullish() });
const equipoMlb = z.object({ display_name: z.string().max(100), abbreviation: z.string().max(10).nullish() });
const estadoFuente = z.enum(['scheduled', 'in_progress', 'final', 'postponed', 'canceled', 'delayed', 'suspended', 'abandoned', 'unknown']);
const instante = z.iso.datetime({ offset: true }).nullish();
const puntosFuente = z.int().min(0).max(999).nullish();

const esquemaCartelera = z.object({ data: z.array(z.unknown()).max(100), meta: z.object({ next_cursor: z.union([z.int(), z.string()]).nullish() }).nullish() });

const esquemaJuegoNbaNfl = z.object({
  id: z.int().min(0),
  datetime: instante,
  date: z.string().max(40).nullish(),
  status_state: estadoFuente,
  period: z.int().nullish(),
  postseason: z.boolean().nullish(),
  week: z.int().nullish(),
  home_team: equipoNba,
  visitor_team: equipoNba,
  home_team_score: puntosFuente,
  visitor_team_score: puntosFuente,
});
const esquemaJuegoMlb = z.object({
  id: z.int().min(0),
  date: z.string().max(40).nullish(),
  status_state: estadoFuente,
  period: z.int().nullish(),
  season_type: z.string().max(30).nullish(),
  home_team: equipoMlb,
  away_team: equipoMlb,
  home_team_data: z.object({ runs: puntosFuente }).nullish(),
  away_team_data: z.object({ runs: puntosFuente }).nullish(),
});

const ESTADO: Record<z.infer<typeof estadoFuente>, Partido['estadoFuente']> = {
  scheduled: 'pendiente',
  in_progress: 'en_juego',
  final: 'final',
  postponed: 'aplazado',
  canceled: 'aplazado',
  abandoned: 'aplazado',
  delayed: 'pendiente',
  suspended: 'pendiente',
  unknown: 'pendiente',
};

const FASES: Partial<Record<string, string>> = { postseason: 'Postemporada', spring_training: 'Pretemporada' };

function aInstante(valor: string | null | undefined): string | null {
  const analizado = z.iso.datetime({ offset: true }).safeParse(valor);
  return analizado.success ? new Date(analizado.data).toISOString().replace('.000Z', 'Z') : null;
}

function armar(
  competicion: CompeticionMarcadores,
  id: number,
  inicio: string | null,
  estado: z.infer<typeof estadoFuente>,
  periodo: number | null | undefined,
  fase: string | null,
  local: { nombre: string; abreviatura: string | null },
  visitante: { nombre: string; abreviatura: string | null },
  puntosLocal: number | null | undefined,
  puntosVisitante: number | null | undefined,
  ahora: Date,
): Partido {
  const estadoDelPartido = ESTADO[estado];
  const conPuntos = puntosLocal != null && puntosVisitante != null;
  // En curso con 0-0 y sin periodo en marcha, la fuente aún no ha empezado a contar: desconocido.
  const sinContar = estadoDelPartido === 'en_juego' && puntosLocal === 0 && puntosVisitante === 0 && !periodo;
  const hayMarcador = conPuntos && (estadoDelPartido === 'final' || (estadoDelPartido === 'en_juego' && !sinContar));
  return {
    id: `${competicion}-${id}`,
    competicion,
    fase,
    fechaHoraUtc: inicio,
    local,
    visitante,
    marcador: hayMarcador ? { local: puntosLocal, visitante: puntosVisitante } : null,
    estadoFuente: estadoDelPartido,
    // La API gratuita no declara la hora de última modificación del partido: se usa la de esta lectura.
    actualizadoFuente: ahora.toISOString().replace(/\.\d{3}Z$/, 'Z'),
  };
}

/** Función pura: respuesta de `games` de balldontlie → partidos validados de una competición. */
export function convertirBalldontlie(bruto: unknown, competicion: CompeticionMarcadores, ahora: Date): { partidos: Partido[]; paginaIncompleta: boolean; descartados: number } {
  const cartelera = esquemaCartelera.safeParse(bruto);
  if (!cartelera.success) throw new ErrorDatos('Respuesta de balldontlie con formato inesperado.');
  const partidos: Partido[] = [];
  let descartados = 0;
  for (const crudo of cartelera.data.data) {
    let partido: Partido | null = null;
    if (competicion === 'mlb') {
      const j = esquemaJuegoMlb.safeParse(crudo);
      if (j.success) {
        const g = j.data;
        partido = armar(competicion, g.id, aInstante(g.date), g.status_state, g.period, (g.season_type && FASES[g.season_type]) || null, { nombre: g.home_team.display_name, abreviatura: g.home_team.abbreviation ?? null }, { nombre: g.away_team.display_name, abreviatura: g.away_team.abbreviation ?? null }, g.home_team_data?.runs, g.away_team_data?.runs, ahora);
      }
    } else {
      const j = esquemaJuegoNbaNfl.safeParse(crudo);
      if (j.success) {
        const g = j.data;
        const fase = g.postseason ? 'Postemporada' : competicion === 'nfl' && g.week ? `Semana ${g.week}` : null;
        partido = armar(competicion, g.id, aInstante(g.datetime ?? g.date), g.status_state, g.period, fase, { nombre: g.home_team.full_name, abreviatura: g.home_team.abbreviation ?? null }, { nombre: g.visitor_team.full_name, abreviatura: g.visitor_team.abbreviation ?? null }, g.home_team_score, g.visitor_team_score, ahora);
      }
    }
    if (partido) partidos.push(partido);
    else descartados++;
  }
  if (partidos.length === 0 && descartados > 0) throw new ErrorDatos(`balldontlie (${competicionesMarcadores[competicion].codigo}): ningún juego con la forma esperada.`);
  return { partidos, paginaIncompleta: cartelera.data.meta?.next_cursor != null, descartados };
}
