import { z } from 'zod';
import { estadosFuenteNoticias, estadosRobots, motivoUrlNoPermitida } from './fuentes.ts';
import { patronIdServicio } from './ficha.ts';

/**
 * Registro de fuentes de los servicios con recolector propio (tiempo, efemérides,
 * tasa informal, apagones, bolita…). Igual que en noticias, toda fuente nace
 * «pendiente»: el recolector solo lee las «aprobado», y aprobar exige haber
 * revisado los términos. La URL es la base de lectura: el adaptador solo añade
 * rutas o parámetros que él mismo conoce, nunca valores de consumidores.
 */

export const rolesFuenteServicio = ['principal', 'respaldo', 'cotejo', 'enlace'] as const;
/** «enlace»: candidata que solo se menciona (nunca se lee ni se copia su contenido). */
export const formatosFuenteServicio = ['json', 'html', 'enlace'] as const;
export const patronIdFuenteServicio = /^[a-z0-9][a-z0-9-]{1,59}$/;

const urlHttps = z.url({ protocol: /^https$/ }).max(300);
const urlLectura = z
  .string()
  .trim()
  .max(300)
  .superRefine((valor, ctx) => {
    const motivo = motivoUrlNoPermitida(valor);
    if (motivo) ctx.addIssue({ code: 'custom', message: motivo });
  });

/** Campos que edita el operador (los demás los gestiona el recolector). */
export const esquemaDatosFuenteServicio = z.object({
  nombre: z.string().trim().min(1).max(120),
  url: urlLectura,
  urlSitio: urlHttps,
  urlTerminos: urlHttps.nullable(),
  licencia: z.string().trim().min(1).max(200),
  atribucion: z.string().trim().max(300),
  /** Resumen de lo que permiten los términos y la evidencia revisada. */
  notasTerminos: z.string().trim().max(2000),
});
export type DatosFuenteServicio = z.infer<typeof esquemaDatosFuenteServicio>;

export const esquemaFuenteServicio = esquemaDatosFuenteServicio.extend({
  id: z.string().regex(patronIdFuenteServicio),
  servicioId: z.string().regex(patronIdServicio),
  rol: z.enum(rolesFuenteServicio),
  formato: z.enum(formatosFuenteServicio),
  estado: z.enum(estadosFuenteNoticias),
  /** Fuente de ejemplo servida desde fixtures; solo válida en MODO local. */
  esEjemplo: z.boolean(),
  robots: z.enum(estadosRobots),
  robotsComprobadoEn: z.iso.datetime().nullable(),
  ultimaLecturaEn: z.iso.datetime().nullable(),
  actualizadoEn: z.iso.datetime(),
});
export type FuenteServicio = z.infer<typeof esquemaFuenteServicio>;
