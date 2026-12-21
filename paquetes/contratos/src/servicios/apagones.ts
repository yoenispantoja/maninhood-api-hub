import { z } from 'zod';
import { esquemaInstantanea, listaCsv } from '../comunes.ts';

/**
 * /v1/apagones: situación eléctrica de Cuba (parte nacional del SEN, estado de la
 * red, unidades de las centrales fuera de servicio e incidencias recientes).
 * Solo hechos: cifras, fechas y estados. Nunca texto de artículos. Todo lo que la
 * fuente no confirma es null. Se sirve desde una instantánea que reescribe el
 * recolector; ninguna petición consulta a la fuente.
 */

export const camposApagones = ['parte', 'red', 'centrales', 'incidencias'] as const;
export const estadosRed = ['interconectado', 'caida_total', 'recuperacion'] as const;
export const estadosUnidad = ['averia', 'mantenimiento', 'desconectada'] as const;

export const esquemaConsultaApagones = z.strictObject({
  // Forma validada aquí; que sea un día real da 422 FECHA_NO_ADMITIDA en el servicio.
  fecha: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .meta({ description: 'Día (AAAA-MM-DD, hora de Cuba). Deja solo las incidencias de ese día y el parte si es de ese día. La red y las centrales son el estado más reciente y no se filtran.', example: '2026-12-21' }),
  campos: listaCsv(camposApagones, camposApagones.length)
    .optional()
    .meta({ description: `Bloques a devolver: ${camposApagones.join(', ')}.` }),
});

const mw = z.int().min(0).max(10_000);

/** Parte nacional del SEN. Los MW que la página no da quedan en null. */
export const esquemaParteApagones = z.object({
  /** Día del parte (hora de Cuba). Puede ser anterior a hoy: la fuente actualiza el parte una vez al día. */
  fecha: z.iso.date(),
  /** Previsión para el horario de máxima demanda. */
  disponibilidadMw: mw.nullable(),
  demandaMw: mw.nullable(),
  deficitMw: mw.nullable(),
  afectacionPrevistaMw: mw.nullable(),
  /** Última medición informada del día (por ejemplo a las 06:00). */
  ultimaMedicion: z.object({ hora: z.string().regex(/^\d{2}:\d{2}$/), disponibilidadMw: mw.nullable(), demandaMw: mw.nullable() }).nullable(),
  /** Afectación máxima registrada el día anterior. */
  cierreAnterior: z.object({ fecha: z.iso.date(), afectacionMaximaMw: mw }).nullable(),
});

export const esquemaRedApagones = z.object({ estado: z.enum(estadosRed).nullable() });

export const esquemaUnidadApagones = z.object({
  central: z.string().min(1).max(60),
  unidad: z.int().min(1).max(30),
  estado: z.enum(estadosUnidad),
});

export const esquemaIncidenciaApagones = z.object({
  /** Hora de Cuba con su desplazamiento. */
  momento: z.iso.datetime({ offset: true }),
  /** Etiqueta corta de la fuente (por ejemplo «Servicio eléctrico restablecido»). */
  tipo: z.string().min(1).max(60),
  programada: z.boolean(),
  /** Circuito, municipios o poblados afectados. */
  lugar: z.string().min(1).max(200),
  causa: z.string().max(120).nullable(),
  /** Entidad que comunicó el hecho (por ejemplo una empresa eléctrica provincial). */
  fuente: z.string().min(1).max(100),
});

export const maxUnidadesApagones = 60;
export const maxIncidenciasApagones = 10;

/** Contenido de la instantánea. null = el bloque no se pudo confirmar en la lectura. */
export const esquemaDatosInstantaneaApagones = z.object({
  parte: esquemaParteApagones.nullable(),
  red: esquemaRedApagones,
  centrales: z.array(esquemaUnidadApagones).max(maxUnidadesApagones).nullable(),
  incidencias: z.array(esquemaIncidenciaApagones).max(maxIncidenciasApagones).nullable(),
});
export type DatosApagones = z.infer<typeof esquemaDatosInstantaneaApagones>;

export const esquemaInstantaneaApagones = esquemaInstantanea('apagones', esquemaDatosInstantaneaApagones);
export type InstantaneaApagones = z.infer<typeof esquemaInstantaneaApagones>;

/** Elemento público (con `campos`, solo los bloques pedidos). */
export const esquemaDatosApagones = z.array(esquemaDatosInstantaneaApagones.partial());
