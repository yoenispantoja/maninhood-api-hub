import { z } from 'zod';
import { esquemaInstantanea, listaCsv, parametroCantidad, parametroPagina } from '../comunes.ts';

/**
 * /v1/marcadores: resultados y partidos de varios deportes en el mundo, incluidos los que se juegan ahora.
 * Un solo servicio parametrizable por deporte y competición. Solo hechos (equipos, marcador, estado, hora UTC);
 * ni crónicas, ni escudos, ni fotos. Se sirve desde UNA instantánea que escribe el colector (OpenLigaDB y
 * balldontlie); ninguna petición consulta a la fuente.
 *
 * Reglas de oro: un marcador desconocido es null, nunca 0-0; «en juego» se deduce de la hora de inicio y de la
 * bandera de partido terminado de la fuente, no de un reloj en tiempo real; son datos voluntarios que pueden
 * retrasarse y no son oficiales.
 */

export const deportesMarcadores = ['futbol', 'baloncesto', 'beisbol', 'futbol-americano'] as const;
export type DeporteMarcadores = (typeof deportesMarcadores)[number];
export const origenesMarcadores = ['openligadb', 'balldontlie'] as const;
export type OrigenMarcadores = (typeof origenesMarcadores)[number];

/** Duración máxima razonable de un partido (incluye prórroga y penales): pasada, sin resultado se dice «sin_resultado». */
export const duracionMinutosPorDeporte: Record<DeporteMarcadores, number> = { futbol: 180, baloncesto: 210, beisbol: 300, 'futbol-americano': 270 };

/**
 * Competiciones del catálogo. Añadir una es una decisión de catálogo (fuente, licencia y presupuesto), no un
 * parámetro libre. `codigo` y `temporada` son los de la fuente: algunas ligas cambian de código cada año
 * (p. ej. uel2026), por eso viven aquí y no dispersos en el colector.
 */
export const competicionesMarcadores = {
  'premier-league': { nombre: 'Premier League (Inglaterra)', deporte: 'futbol', origen: 'openligadb', codigo: 'pl', temporada: 2026 },
  'champions-league': { nombre: 'UEFA Champions League', deporte: 'futbol', origen: 'openligadb', codigo: 'ucl', temporada: 2026 },
  'europa-league': { nombre: 'UEFA Europa League', deporte: 'futbol', origen: 'openligadb', codigo: 'uel2026', temporada: 2026 },
  'conference-league': { nombre: 'UEFA Conference League', deporte: 'futbol', origen: 'openligadb', codigo: 'uecl2026', temporada: 2026 },
  bundesliga: { nombre: 'Bundesliga (Alemania)', deporte: 'futbol', origen: 'openligadb', codigo: 'bl1', temporada: 2026 },
  eredivisie: { nombre: 'Eredivisie (Países Bajos)', deporte: 'futbol', origen: 'openligadb', codigo: 'ERE', temporada: 2026 },
  nba: { nombre: 'NBA', deporte: 'baloncesto', origen: 'balldontlie', codigo: 'nba', temporada: 2026 },
  mlb: { nombre: 'MLB (Grandes Ligas)', deporte: 'beisbol', origen: 'balldontlie', codigo: 'mlb', temporada: 2026 },
  nfl: { nombre: 'NFL', deporte: 'futbol-americano', origen: 'balldontlie', codigo: 'nfl', temporada: 2026 },
} as const satisfies Record<string, { nombre: string; deporte: DeporteMarcadores; origen: OrigenMarcadores; codigo: string; temporada: number }>;
export type CompeticionMarcadores = keyof typeof competicionesMarcadores;
export const idsCompeticionesMarcadores = Object.keys(competicionesMarcadores) as [CompeticionMarcadores, ...CompeticionMarcadores[]];

/** Fuente registrada de cada origen (retirar una borra la instantánea y el colector deja de usarla). */
export const fuenteDeOrigenMarcadores: Record<OrigenMarcadores, string> = { openligadb: 'openligadb-marcadores', balldontlie: 'balldontlie-marcadores' };

export const estadosMarcador = ['programado', 'en_juego', 'final', 'aplazado', 'sin_resultado'] as const;
export type EstadoMarcador = (typeof estadosMarcador)[number];
export const camposMarcadores = ['id', 'deporte', 'competicion', 'fase', 'fechaHoraUtc', 'local', 'visitante', 'marcador', 'estado', 'actualizadoEn'] as const;

export const MAX_PARTIDOS = 600;
/** Un día de Cuba admite como mucho esta ventana (desde/hasta). */
export const MAX_DIAS_VENTANA = 7;
export const VIGENCIA_MARCADORES_HORAS = 12;
export const ANTIGUEDAD_MAXIMA_MARCADORES_HORAS = 72;
/** Una competición con partidos en juego sin verificarse en este tiempo se declara desactualizada. */
export const MINUTOS_DESACTUALIZADA_EN_JUEGO = 60;
/** Fuera de partidos en juego, el colector verifica cada 8 h: pasadas estas horas se declara desactualizada. */
export const HORAS_DESACTUALIZADA_EN_REPOSO = 14;

export const esquemaConsultaMarcadores = z.strictObject({
  deporte: z.enum(deportesMarcadores).optional().meta({ description: `Deporte (${deportesMarcadores.join(', ')}).`, example: 'futbol' }),
  competicion: z.enum(idsCompeticionesMarcadores).optional().meta({ description: `Competición (${idsCompeticionesMarcadores.join(', ')}).`, example: 'bundesliga' }),
  estado: z.enum(estadosMarcador).optional().meta({ description: `Estado: ${estadosMarcador.join(', ')}. «sin_resultado»: pasó el tiempo previsto y la fuente no publica resultado.`, example: 'en_juego' }),
  fecha: z.iso.date().optional().meta({ description: 'Día del partido (AAAA-MM-DD, hora de Cuba). No se combina con desde/hasta.', example: '2026-12-21' }),
  desde: z.iso.date().optional().meta({ description: `Inicio de una ventana de días (hora de Cuba, máximo ${MAX_DIAS_VENTANA} días).`, example: '2026-12-19' }),
  hasta: z.iso.date().optional().meta({ description: 'Fin de la ventana (inclusive). Requiere desde.', example: '2026-12-21' }),
  equipo: z.string().trim().min(3).max(40).optional().meta({ description: 'Parte del nombre de un equipo (sin acentos ni mayúsculas, mínimo 3 letras); juega de local o visitante.', example: 'bayern' }),
  cantidad: parametroCantidad.optional().meta({ description: 'Elementos por página (1–50, por defecto 20).' }),
  pagina: parametroPagina.optional().meta({ description: 'Página (1–10).' }),
  campos: listaCsv(camposMarcadores, camposMarcadores.length)
    .optional()
    .meta({ description: `Campos a devolver: ${camposMarcadores.join(', ')}. Siempre se incluyen id y estado.` }),
});

const esquemaEquipo = z.object({
  nombre: z.string().min(1).max(80),
  /** null si la fuente no da sigla: nunca se inventa. */
  abreviatura: z.string().min(1).max(12).nullable(),
});
const puntos = z.int().min(0).max(999);

/** Estado tal como lo declara la fuente; «pendiente» = sin terminar, y si juega o no se deduce de la hora. */
export const estadosFuenteMarcador = ['pendiente', 'en_juego', 'final', 'aplazado'] as const;

/** Partido tal como se guarda en la instantánea. */
export const esquemaPartido = z
  .object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]{2,60}$/),
    competicion: z.enum(idsCompeticionesMarcadores),
    fase: z.string().min(1).max(40).nullable(),
    /** Instante UTC; null si el calendario aún no lo fija. */
    fechaHoraUtc: z.iso.datetime().nullable(),
    local: esquemaEquipo,
    visitante: esquemaEquipo,
    /** null = desconocido (nunca 0-0). */
    marcador: z.object({ local: puntos, visitante: puntos }).nullable(),
    estadoFuente: z.enum(estadosFuenteMarcador),
    /** Última modificación que declara la fuente (puede ser anterior al partido: no se oculta). */
    actualizadoFuente: z.iso.datetime().nullable(),
  })
  .superRefine((p, ctx) => {
    if (p.marcador && (p.estadoFuente === 'aplazado' || (p.estadoFuente === 'pendiente' && p.fechaHoraUtc === null))) {
      ctx.addIssue({ code: 'custom', path: ['marcador'], message: 'Un partido sin jugar no tiene marcador (null, nunca 0-0).' });
    }
  });
export type Partido = z.infer<typeof esquemaPartido>;

/** Estado de lectura de cada competición, para decidir cuándo volver a preguntar y qué tan fresca es. */
export const esquemaEstadoCompeticion = z.object({
  id: z.enum(idsCompeticionesMarcadores),
  /** Último instante en que la fuente confirmó los datos (redondeado: reescribir en KV cuesta). */
  verificadoEn: z.iso.datetime(),
  /** Jornada vigente en la fuente (solo OpenLigaDB). */
  grupo: z.string().max(40).nullable(),
  /** Marca de «último cambio» de la fuente para no descargar si no cambió (solo OpenLigaDB). */
  ultimoCambio: z.string().max(40).nullable(),
});

export const esquemaDatosInstantaneaMarcadores = z.object({
  competiciones: z.array(esquemaEstadoCompeticion).max(idsCompeticionesMarcadores.length),
  partidos: z.array(esquemaPartido).max(MAX_PARTIDOS),
});
export type DatosMarcadores = z.infer<typeof esquemaDatosInstantaneaMarcadores>;
export const esquemaInstantaneaMarcadores = esquemaInstantanea('marcadores', esquemaDatosInstantaneaMarcadores);
export type InstantaneaMarcadores = z.infer<typeof esquemaInstantaneaMarcadores>;
export const SEGMENTO_MARCADORES = 'partidos';

/**
 * Estado que se muestra AHORA: la instantánea guarda lo que dijo la fuente y el reloj decide el resto, así un
 * partido que empezó entre dos lecturas ya consta «en_juego» sin gastar una llamada.
 */
export function estadoEfectivoMarcador(p: Pick<Partido, 'estadoFuente' | 'fechaHoraUtc' | 'competicion'>, ahoraMs: number): EstadoMarcador {
  if (p.estadoFuente === 'final') return 'final';
  if (p.estadoFuente === 'aplazado') return 'aplazado';
  if (p.fechaHoraUtc === null) return 'programado';
  const inicio = Date.parse(p.fechaHoraUtc);
  if (ahoraMs < inicio && p.estadoFuente === 'pendiente') return 'programado';
  const fin = inicio + duracionMinutosPorDeporte[competicionesMarcadores[p.competicion].deporte] * 60_000;
  return ahoraMs <= fin ? 'en_juego' : 'sin_resultado';
}

/** Elemento público de /v1/marcadores. */
export const esquemaPartidoPublico = z.object({
  id: z.string(),
  deporte: z.enum(deportesMarcadores),
  competicion: z.enum(idsCompeticionesMarcadores),
  fase: z.string().nullable(),
  fechaHoraUtc: z.string().nullable(),
  local: esquemaEquipo,
  visitante: esquemaEquipo,
  /** null cuando se desconoce; nunca 0-0 por defecto. */
  marcador: z.object({ local: z.int(), visitante: z.int() }).nullable(),
  estado: z.enum(estadosMarcador),
  actualizadoEn: z.string(),
});
export const esquemaDatosMarcadores = z.array(esquemaPartidoPublico.partial().required({ id: true, estado: true }));
