import { z } from 'zod';
import { enteroTexto, esquemaInstantanea, listaCsv, parametroCantidad, parametroPagina } from '../comunes.ts';

/**
 * /v1/deportes: encuentros, resultados y posiciones de competiciones deportivas (un solo servicio
 * parametrizable por competición y deporte; béisbol primero, fútbol después). Solo hechos: equipos,
 * marcador, estado y fecha; nunca crónicas, fotos ni logos. Se sirve desde instantáneas que un socio
 * autorizado EMPUJA a la ingesta de la API (ZonaDeStrike); ninguna petición consulta a la fuente.
 *
 * Regla de oro: un marcador desconocido es null, nunca 0-0.
 */

export const deportesAdmitidos = ['beisbol', 'futbol'] as const;
/** Competiciones del catálogo y su deporte. Una nueva es una decisión de catálogo, no un parámetro libre. */
export const competicionesDeportes = { snb: 'beisbol', 'copa-mundial-2026': 'futbol' } as const satisfies Record<string, (typeof deportesAdmitidos)[number]>;
export const idsCompeticionesDeportes = ['snb', 'copa-mundial-2026'] as const;
export type CompeticionDeportes = (typeof idsCompeticionesDeportes)[number];
export const nombresCompeticiones: Record<CompeticionDeportes, string> = { snb: 'Serie Nacional de Béisbol', 'copa-mundial-2026': 'Copa Mundial de Fútbol 2026' };

export const estadosEncuentro = ['programado', 'en_juego', 'final', 'suspendido', 'aplazado'] as const;
export const camposDeportes = ['id', 'competicion', 'deporte', 'temporada', 'fase', 'fechaHoraUtc', 'local', 'visitante', 'marcador', 'estado', 'detalle', 'estadio', 'actualizadoEn'] as const;

/** Máximos de una instantánea (una temporada de la Serie Nacional ronda los 400 juegos de calendario). */
export const MAX_ENCUENTROS = 600;
export const MAX_POSICIONES = 64;
/** Tamaño máximo del cuerpo de la ingesta. */
export const MAX_BYTES_INGESTA = 262_144;
/** Vigencia y límite de una instantánea (el socio empuja cada 30–60 min en ventana de juego y 1 vez al día fuera). */
export const VIGENCIA_DEPORTES_HORAS = 3;
export const ANTIGUEDAD_MAXIMA_DEPORTES_HORAS = 26;

const enlaceSimple = z.url({ protocol: /^https$/ }).max(300);
const codigoEquipo = z.string().regex(/^[A-Za-z0-9]{2,10}$/).transform((v) => v.toUpperCase());

export const esquemaConsultaDeportes = z.strictObject({
  competicion: z.enum(idsCompeticionesDeportes).optional().meta({ description: `Competición (${idsCompeticionesDeportes.join(', ')}). Sin ella se reúnen las que tengan datos.`, example: 'snb' }),
  fecha: z.iso.date().optional().meta({ description: 'Día del encuentro (AAAA-MM-DD, hora de Cuba).', example: '2026-12-21' }),
  estado: z.enum(estadosEncuentro).optional().meta({ description: `Estado: ${estadosEncuentro.join(', ')}.`, example: 'final' }),
  equipo: codigoEquipo.optional().meta({ description: 'Código del equipo (el que devuelve la propia API en local.codigo o visitante.codigo); juega de local o visitante.', example: 'IND' }),
  cantidad: parametroCantidad.optional().meta({ description: 'Elementos por página (1–50, por defecto 20).' }),
  pagina: parametroPagina.optional().meta({ description: 'Página (1–10).' }),
  campos: listaCsv(camposDeportes, camposDeportes.length)
    .optional()
    .meta({ description: `Campos a devolver: ${camposDeportes.join(', ')}. Siempre se incluyen id y estado.` }),
});

const marcadorEntero = z.int().min(0).max(99);
export const esquemaEquipoDeportes = z.object({
  /** null si el socio no tiene sigla: nunca se inventa una. */
  codigo: z.string().regex(/^[A-Z0-9]{2,10}$/).nullable(),
  nombre: z.string().min(1).max(80),
});

/** Encuentro tal como se guarda y se sirve. */
export const esquemaEncuentro = z
  .object({
    id: z.string().regex(/^[a-z0-9][a-z0-9._-]{0,63}$/),
    fase: z.string().min(1).max(40).nullable(),
    /** Instante UTC; null si el calendario aún no lo fija. */
    fechaHoraUtc: z.iso.datetime().nullable(),
    local: esquemaEquipoDeportes,
    visitante: esquemaEquipoDeportes,
    marcador: z.object({ local: marcadorEntero.nullable(), visitante: marcadorEntero.nullable() }),
    estado: z.enum(estadosEncuentro),
    /** Texto corto de la fuente, p. ej. «Fin 7ma». */
    detalle: z.string().min(1).max(60).nullable(),
    estadio: z.string().min(1).max(80).nullable(),
  })
  .superRefine((e, ctx) => {
    const { local, visitante } = e.marcador;
    const problema = (mensaje: string) => ctx.addIssue({ code: 'custom', path: ['marcador'], message: mensaje });
    if ((local === null) !== (visitante === null)) problema('El marcador es completo o null: no se admite medio marcador.');
    if ((e.estado === 'programado' || e.estado === 'aplazado') && local !== null) problema('Un encuentro sin jugar no tiene marcador (null, nunca 0-0).');
    if ((e.estado === 'final' || e.estado === 'en_juego') && local === null) problema('Un encuentro en juego o terminado necesita marcador.');
  });
export type Encuentro = z.infer<typeof esquemaEncuentro>;

const conteo = z.int().min(0).max(999);
export const esquemaPosicion = z.object({
  /** Grupo o zona (fútbol) o null (béisbol). */
  grupo: z.string().min(1).max(50).nullable(),
  equipo: esquemaEquipoDeportes,
  jg: conteo,
  jp: conteo,
  /** Empates y goles: solo fútbol; null si el deporte no los usa. */
  pe: conteo.nullable(),
  gf: conteo.nullable(),
  gc: conteo.nullable(),
  orden: z.int().min(0).max(999),
});
export type Posicion = z.infer<typeof esquemaPosicion>;

/** Contenido de la instantánea por competición. */
export const esquemaDatosInstantaneaDeportes = z.object({
  competicion: z.enum(idsCompeticionesDeportes),
  deporte: z.enum(deportesAdmitidos),
  temporada: z.string().min(1).max(20),
  /** El socio declara que le faltan jornadas: se avisa en cada respuesta. */
  coberturaParcial: z.boolean(),
  encuentros: z.array(esquemaEncuentro).max(MAX_ENCUENTROS),
  posiciones: z.array(esquemaPosicion).max(MAX_POSICIONES),
});
export type DatosDeportes = z.infer<typeof esquemaDatosInstantaneaDeportes>;
export const esquemaInstantaneaDeportes = esquemaInstantanea('deportes', esquemaDatosInstantaneaDeportes);
export type InstantaneaDeportes = z.infer<typeof esquemaInstantaneaDeportes>;

/** Elemento público de /v1/deportes. */
export const esquemaEncuentroPublico = z.object({
  id: z.string(),
  competicion: z.enum(idsCompeticionesDeportes),
  deporte: z.enum(deportesAdmitidos),
  temporada: z.string(),
  fase: z.string().nullable(),
  fechaHoraUtc: z.string().nullable(),
  local: esquemaEquipoDeportes,
  visitante: esquemaEquipoDeportes,
  marcador: z.object({ local: z.int().nullable(), visitante: z.int().nullable() }),
  estado: z.enum(estadosEncuentro),
  detalle: z.string().nullable(),
  estadio: z.string().nullable(),
  actualizadoEn: z.string(),
});
export const esquemaDatosDeportes = z.array(esquemaEncuentroPublico.partial().required({ id: true, estado: true }));

/** /v1/deportes/posiciones */
export const esquemaConsultaPosicionesDeportes = z.strictObject({
  competicion: z.enum(idsCompeticionesDeportes).meta({ description: 'Competición (obligatoria): las tablas de dos competiciones no se mezclan.', example: 'snb' }),
  grupo: z.string().trim().min(1).max(50).optional().meta({ description: 'Grupo o zona (fútbol).', example: 'A' }),
  cantidad: enteroTexto(1, 50).optional().meta({ description: 'Elementos por página (1–50, por defecto 50).' }),
  pagina: parametroPagina.optional().meta({ description: 'Página (1–10).' }),
});
export const esquemaPosicionPublica = z.object({
  competicion: z.enum(idsCompeticionesDeportes),
  temporada: z.string(),
  grupo: z.string().nullable(),
  puesto: z.int(),
  equipo: esquemaEquipoDeportes,
  jugados: z.int(),
  ganados: z.int(),
  perdidos: z.int(),
  empatados: z.int().nullable(),
  golesFavor: z.int().nullable(),
  golesContra: z.int().nullable(),
  /** Solo fútbol: 3 por victoria y 1 por empate. */
  puntos: z.int().nullable(),
});
export const esquemaDatosPosicionesDeportes = z.array(esquemaPosicionPublica);

/**
 * Cuerpo de la ingesta (POST /ingesta/deportes): una competición por petición. Idempotente: reenviar el
 * mismo cuerpo no escribe. `generadoEn` no puede ser futuro ni de hace más de 26 h ni anterior a lo ya guardado.
 */
export const esquemaIngestaDeportes = z.strictObject({
  version: z.literal(1),
  generadoEn: z.iso.datetime({ offset: true }),
  competicion: z.enum(idsCompeticionesDeportes),
  temporada: z.string().min(1).max(20),
  /** Quien origina los datos, para el crédito de cada respuesta. */
  fuente: z.strictObject({ nombre: z.string().min(1).max(80), enlace: enlaceSimple }),
  coberturaParcial: z.boolean().default(false),
  encuentros: z.array(esquemaEncuentro).max(MAX_ENCUENTROS),
  posiciones: z.array(esquemaPosicion).max(MAX_POSICIONES).default([]),
});
export type IngestaDeportes = z.infer<typeof esquemaIngestaDeportes>;

/** Fuente registrada: pausarla o rechazarla retira las instantáneas de deportes al instante. */
export const IDENTIFICADOR_FUENTE_DEPORTES = 'zonadestrike-deportes';
