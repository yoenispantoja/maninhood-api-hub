import { z } from 'zod';
import { esquemaInstantanea, listaCsv, parametroCantidad, parametroPagina } from '../comunes.ts';

/**
 * /v1/beisbol-cubano: posiciones y estadísticas de la Serie Nacional de Béisbol de Cuba.
 *
 * ORIGEN: el sitio de la Federación Cubana de Béisbol (beisbolcubano.cu), extraído por ZonaDeStrike en su
 * propio flujo de GitHub Actions; ese flujo EMPUJA los datos a la ingesta de esta API. La API pública nunca
 * consulta a ZonaDeStrike ni a la federación. Los términos de la federación NO se han revisado: la fuente nace
 * «pendiente» y solo Yoenis la aprueba.
 *
 * Solo hechos: nombre, equipo, posición y estadísticas. Sin fotos, números de camiseta ni datos personales.
 * Un dato que la fuente no publica es null, nunca 0. `outs` guarda las entradas como outs (3.2 entradas = 11).
 */

export const IDENTIFICADOR_FUENTE_BEISBOL = 'zonadestrike-beisbol';
export const MAX_BYTES_INGESTA_BEISBOL = 262_144;
/** El envío llega dos veces al día: pasado este tiempo se declara desactualizado y, mucho después, deja de servirse. */
export const VIGENCIA_BEISBOL_HORAS = 30;
export const ANTIGUEDAD_MAXIMA_BEISBOL_HORAS = 14 * 24;
/** Un envío con más horas de antigüedad que esta se rechaza: nunca se acepta un dato viejo como si fuera nuevo. */
export const ENVIO_MAXIMO_ANTIGUEDAD_HORAS = 48;

/** Equipos de la Serie Nacional: código de la fuente → nombre. */
export const equiposBeisbolCubano = {
  PRI: 'Pinar del Río',
  ART: 'Artemisa',
  IND: 'Industriales',
  MAY: 'Mayabeque',
  MTZ: 'Matanzas',
  IJV: 'Isla de la Juventud',
  CFG: 'Cienfuegos',
  VCL: 'Villa Clara',
  SSP: 'Sancti Spíritus',
  CAV: 'Ciego de Ávila',
  CMG: 'Camagüey',
  LTU: 'Las Tunas',
  HOL: 'Holguín',
  GRA: 'Granma',
  SCU: 'Santiago de Cuba',
  GTM: 'Guantánamo',
} as const;
export type CodigoEquipo = keyof typeof equiposBeisbolCubano;
export const codigosEquipo = Object.keys(equiposBeisbolCubano) as [CodigoEquipo, ...CodigoEquipo[]];

export const gruposEstadisticas = ['bateo', 'pitcheo', 'fildeo'] as const;
export type GrupoEstadisticas = (typeof gruposEstadisticas)[number];
export const posicionesBeisbol = ['P', 'C', 'IF', 'OF'] as const;

interface Columna {
  /** Encabezado de la fuente (abreviatura usual en el béisbol cubano). */
  fuente: string;
  nombre: string;
  /** Tasa (cociente): exige un mínimo de participación para ser líder. */
  tasa?: true;
  /** En los líderes manda el valor menor (efectividad, WHIP…). */
  menor?: true;
  /** Texto en lugar de número. */
  texto?: true;
}

/**
 * Estadísticas publicadas por grupo. La clave es la del contrato; `fuente` es la columna de origen.
 * `outs` (INN en la fuente) son entradas × 3 y se conserva con ese significado.
 */
export const columnasEstadisticas = {
  bateo: {
    cb: { fuente: 'CB', nombre: 'Comparecencias al bate' },
    vb: { fuente: 'VB', nombre: 'Veces al bate' },
    c: { fuente: 'C', nombre: 'Carreras anotadas' },
    h: { fuente: 'H', nombre: 'Hits' },
    ave: { fuente: 'AVE', nombre: 'Promedio de bateo', tasa: true },
    obp: { fuente: 'OBP', nombre: 'Porcentaje de embasado', tasa: true },
    dobles: { fuente: '2B', nombre: 'Dobles' },
    triples: { fuente: '3B', nombre: 'Triples' },
    hr: { fuente: 'HR', nombre: 'Jonrones' },
    tb: { fuente: 'TB', nombre: 'Bases totales' },
    slu: { fuente: 'SLU', nombre: 'Slugging', tasa: true },
    ops: { fuente: 'OPS', nombre: 'OPS', tasa: true },
    bb: { fuente: 'BB', nombre: 'Bases por bolas' },
    bi: { fuente: 'BI', nombre: 'Carreras impulsadas' },
    so: { fuente: 'SO', nombre: 'Ponches' },
    br: { fuente: 'BR', nombre: 'Bases robadas' },
    cr: { fuente: 'CR', nombre: 'Cogidos robando' },
  },
  pitcheo: {
    jl: { fuente: 'JL', nombre: 'Juegos lanzados' },
    jg: { fuente: 'JG', nombre: 'Juegos ganados' },
    jp: { fuente: 'JP', nombre: 'Juegos perdidos' },
    pro: { fuente: 'PRO', nombre: 'Promedio de ganados y perdidos', tasa: true },
    js: { fuente: 'JS', nombre: 'Juegos salvados' },
    outs: { fuente: 'INN', nombre: 'Outs lanzados (entradas × 3)' },
    vb: { fuente: 'VB', nombre: 'Veces al bate enfrentadas' },
    h: { fuente: 'H', nombre: 'Hits permitidos' },
    ave: { fuente: 'AVE', nombre: 'Promedio de bateo del contrario', tasa: true, menor: true },
    cp: { fuente: 'CP', nombre: 'Carreras permitidas' },
    cl: { fuente: 'CL', nombre: 'Carreras limpias' },
    pcl: { fuente: 'PCL', nombre: 'Promedio de carreras limpias', tasa: true, menor: true },
    whip: { fuente: 'WHIP', nombre: 'WHIP', tasa: true, menor: true },
    so: { fuente: 'SO', nombre: 'Ponches' },
    bb: { fuente: 'BB', nombre: 'Bases por bolas' },
    hr: { fuente: 'HR', nombre: 'Jonrones permitidos' },
    h9: { fuente: 'H-9', nombre: 'Hits por 9 entradas', tasa: true, menor: true },
    so9: { fuente: 'SO-9', nombre: 'Ponches por 9 entradas', tasa: true },
    bb9: { fuente: 'BB-9', nombre: 'Bases por bolas por 9 entradas', tasa: true, menor: true },
  },
  fildeo: {
    jj: { fuente: 'JJ', nombre: 'Juegos jugados' },
    ji: { fuente: 'JI', nombre: 'Juegos iniciados' },
    outs: { fuente: 'INN', nombre: 'Outs defendidos (entradas × 3)' },
    po: { fuente: 'O', nombre: 'Outs realizados' },
    a: { fuente: 'A', nombre: 'Asistencias' },
    e: { fuente: 'E', nombre: 'Errores' },
    tl: { fuente: 'TL', nombre: 'Lances totales' },
    ave: { fuente: 'AVE', nombre: 'Promedio de fildeo', tasa: true },
    fr: { fuente: 'FR', nombre: 'Factor de rango', tasa: true },
    dp: { fuente: 'DP', nombre: 'Doble plays' },
    pb: { fuente: 'PB', nombre: 'Pelotas pasadas' },
    posiciones: { fuente: 'POSI', nombre: 'Posiciones defendidas', texto: true },
  },
} as const satisfies Record<GrupoEstadisticas, Record<string, Columna>>;

const columnas = columnasEstadisticas as Record<GrupoEstadisticas, Record<string, Columna>>;
export const columnasDe = (grupo: GrupoEstadisticas): Record<string, Columna> => columnas[grupo];
export const todasLasEstadisticas = [...new Set(gruposEstadisticas.flatMap((g) => Object.keys(columnas[g])))] as [string, ...string[]];

/** Estadísticas de un grupo: todas opcionales y null cuando la fuente publica «-». */
const esquemaEstadisticasDe = (grupo: GrupoEstadisticas) =>
  z.strictObject(Object.fromEntries(Object.entries(columnas[grupo]).map(([clave, c]) => [clave, c.texto ? z.string().max(30).nullable() : z.number().finite().nullable()])));

// ---------------------------------------------------------------------------------------------------------------
// Instantáneas (lo que guarda la ingesta y lee la API)

const esquemaEquipoCodigo = z.enum(codigosEquipo);
const esquemaFilaPosicion = z.object({
  equipo: esquemaEquipoCodigo,
  jg: z.int().min(0).max(999),
  jp: z.int().min(0).max(999),
  jj: z.int().min(0).max(999),
  /** Promedio de ganados y perdidos (0–1); null si la fuente no lo publica. */
  pro: z.number().min(0).max(1).nullable(),
  ultimos10: z.object({ jg: z.int().min(0).max(10), jp: z.int().min(0).max(10) }).nullable(),
  racha: z.string().max(10).nullable(),
  /** Diferencia con el líder tal como la publica la fuente (texto: «-» no es un cero). */
  dif: z.string().max(10).nullable(),
});
export const esquemaDatosPosiciones = z.object({
  edicion: z.string().min(1).max(80),
  grupos: z.array(z.object({ titulo: z.string().min(1).max(40), equipos: z.array(esquemaFilaPosicion).min(1).max(20) })).min(1).max(8),
});
export type DatosPosiciones = z.infer<typeof esquemaDatosPosiciones>;

const esquemaJugadorDe = (grupo: GrupoEstadisticas) =>
  z.object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]{2,79}$/),
    nombre: z.string().min(2).max(80),
    equipo: esquemaEquipoCodigo.nullable(),
    posicion: z.enum(posicionesBeisbol).nullable(),
    estadisticas: esquemaEstadisticasDe(grupo),
  });
const esquemaDatosJugadoresDe = (grupo: GrupoEstadisticas) =>
  z.object({ edicion: z.string().min(1).max(80), grupo: z.literal(grupo), jugadores: z.array(esquemaJugadorDe(grupo)).min(1).max(600) });
export const esquemaDatosJugadores = {
  bateo: esquemaDatosJugadoresDe('bateo'),
  pitcheo: esquemaDatosJugadoresDe('pitcheo'),
  fildeo: esquemaDatosJugadoresDe('fildeo'),
} as const;
export type DatosJugadores = z.infer<(typeof esquemaDatosJugadores)[GrupoEstadisticas]>;

/** Partes del envío = segmentos de KV: una petición lee 1 o 2 claves pequeñas. */
export const partesBeisbol = ['posiciones', ...gruposEstadisticas] as const;
export type ParteBeisbol = (typeof partesBeisbol)[number];
export const datosDeParte = { posiciones: esquemaDatosPosiciones, ...esquemaDatosJugadores } as const;

export const esquemaInstantaneaBeisbol = {
  posiciones: esquemaInstantanea('beisbol-cubano', esquemaDatosPosiciones),
  bateo: esquemaInstantanea('beisbol-cubano', esquemaDatosJugadores.bateo),
  pitcheo: esquemaInstantanea('beisbol-cubano', esquemaDatosJugadores.pitcheo),
  fildeo: esquemaInstantanea('beisbol-cubano', esquemaDatosJugadores.fildeo),
} as const;

/**
 * Cuerpo de POST /ingesta/beisbol-cubano/{parte}. Lo construye el script del flujo de ZonaDeStrike
 * (documentacion/fuentes/beisbol-cubano/publicar-en-el-hub.mjs) a partir de los archivos que ese flujo ya produce.
 * `generadoEn` es el instante en que la federación fue extraída (no el del envío).
 */
export const esquemaIngestaBeisbol = (parte: ParteBeisbol) =>
  z.strictObject({ version: z.literal(1), generadoEn: z.iso.datetime({ offset: true }), datos: datosDeParte[parte] });

// ---------------------------------------------------------------------------------------------------------------
// Consultas y datos públicos

export const camposJugadores = ['id', 'nombre', 'equipo', 'equipoNombre', 'posicion', 'grupo', 'estadisticas'] as const;
export const camposPosiciones = ['grupo', 'posicion', 'equipo', 'equipoNombre', 'jg', 'jp', 'jj', 'pro', 'ultimos10', 'racha', 'dif'] as const;

/** Raíz /v1/beisbol-cubano: tabla de posiciones. */
export const esquemaConsultaBeisbolCubano = z.strictObject({
  grupo: z.string().trim().min(1).max(20).optional().meta({ description: 'Grupo de la tabla (por ejemplo «A» o «Grupo B»); sin acentos ni mayúsculas.', example: 'A' }),
  equipo: z.enum(codigosEquipo).optional().meta({ description: `Código de equipo (${codigosEquipo.join(', ')}).`, example: 'IND' }),
  campos: listaCsv(camposPosiciones, camposPosiciones.length).optional().meta({ description: `Campos a devolver: ${camposPosiciones.join(', ')}.` }),
});
export const esquemaFilaPosicionPublica = z.object({
  grupo: z.string(),
  /** Lugar en la tabla del grupo, en el orden de la fuente. */
  posicion: z.int(),
  equipo: z.string(),
  equipoNombre: z.string(),
  jg: z.int(),
  jp: z.int(),
  jj: z.int(),
  pro: z.number().nullable(),
  ultimos10: z.object({ jg: z.int(), jp: z.int() }).nullable(),
  racha: z.string().nullable(),
  dif: z.string().nullable(),
});
export const esquemaDatosBeisbolCubano = z.array(esquemaFilaPosicionPublica.partial().required({ equipo: true }));

/** /v1/beisbol-cubano/lideres */
export const MAX_LIDERES = 25;
export const camposLideres = ['lugar', 'id', 'nombre', 'equipo', 'posicion', 'valor', 'calificado'] as const;
export const esquemaConsultaLideresBeisbol = z.strictObject({
  categoria: z.enum(gruposEstadisticas).default('bateo').meta({ description: 'Grupo de estadísticas: bateo, pitcheo o fildeo. Por defecto bateo.', example: 'bateo' }),
  estadistica: z.enum(todasLasEstadisticas).optional().meta({ description: `Estadística (debe existir en la categoría): ${todasLasEstadisticas.join(', ')}. Por defecto: ave en bateo y fildeo, pcl en pitcheo.`, example: 'hr' }),
  equipo: z.enum(codigosEquipo).optional().meta({ description: 'Solo jugadores de este equipo.', example: 'IND' }),
  calificados: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional()
    .meta({ description: 'Las tasas (promedios, WHIP…) exigen un mínimo de participación; con «false» se listan todos. Por defecto true. Los conteos nunca lo exigen.', example: 'true' }),
  cantidad: z
    .string()
    .regex(/^\d{1,3}$/)
    .transform(Number)
    .pipe(z.int().min(1).max(MAX_LIDERES))
    .optional()
    .meta({ description: `Líderes a devolver (1–${MAX_LIDERES}, por defecto 10). Los empates comparten lugar y se incluyen todos los empatados en el último.` }),
  campos: listaCsv(camposLideres, camposLideres.length).optional().meta({ description: `Campos a devolver: ${camposLideres.join(', ')}. Siempre se incluyen id y valor.` }),
});
export const esquemaLiderPublico = z.object({
  /** Lugar con empates (1, 1, 3). */
  lugar: z.int(),
  id: z.string(),
  nombre: z.string(),
  equipo: z.string().nullable(),
  posicion: z.string().nullable(),
  valor: z.number(),
  /** true si cumple el mínimo de participación de las tasas (los conteos siempre). */
  calificado: z.boolean(),
});
export const esquemaDatosLideresBeisbol = z.array(esquemaLiderPublico);

/** /v1/beisbol-cubano/jugadores */
export const esquemaConsultaJugadoresBeisbol = z.strictObject({
  grupo: z.enum(gruposEstadisticas).default('bateo').meta({ description: 'Grupo de estadísticas: bateo, pitcheo o fildeo. Por defecto bateo.', example: 'pitcheo' }),
  equipo: z.enum(codigosEquipo).optional().meta({ description: 'Código de equipo.', example: 'VCL' }),
  posicion: z.enum(posicionesBeisbol).optional().meta({ description: 'Posición en el roster: P, C, IF u OF.', example: 'P' }),
  q: z.string().trim().min(2).max(40).optional().meta({ description: 'Texto contenido en el nombre (sin acentos ni mayúsculas).', example: 'pereda' }),
  orden: z.enum(todasLasEstadisticas).optional().meta({ description: 'Estadística por la que ordenar (debe existir en el grupo); sin ella, por nombre.', example: 'hr' }),
  sentido: z.enum(['asc', 'desc']).optional().meta({ description: 'Sentido del orden. Por defecto desc con `orden` y asc por nombre.' }),
  cantidad: parametroCantidad.optional().meta({ description: 'Elementos por página (1–50, por defecto 20).' }),
  pagina: parametroPagina.optional().meta({ description: 'Página (1–10).' }),
  campos: listaCsv(camposJugadores, camposJugadores.length).optional().meta({ description: `Campos a devolver: ${camposJugadores.join(', ')}. Siempre se incluye id.` }),
});
export const esquemaJugadorPublico = z.object({
  id: z.string(),
  nombre: z.string(),
  equipo: z.string().nullable(),
  equipoNombre: z.string().nullable(),
  posicion: z.string().nullable(),
  grupo: z.enum(gruposEstadisticas),
  /** Claves según el grupo (ver `columnasEstadisticas`); null = la fuente no publica el dato. */
  estadisticas: z.record(z.string(), z.union([z.number(), z.string()]).nullable()),
});
export const esquemaDatosJugadoresBeisbol = z.array(esquemaJugadorPublico.partial().required({ id: true }));

/** Nombre normalizado de un grupo para comparar («Grupo A» ≡ «a»). */
export const claveGrupo = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/^grupo\s+/, '')
    .trim();
