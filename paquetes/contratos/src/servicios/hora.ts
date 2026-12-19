import { z } from 'zod';
import { enteroTexto, listaCsv } from '../comunes.ts';

/**
 * /v1/hora: hora actual por zona IANA, calculada localmente (sin proveedor).
 * Admite cualquier zona de la base IANA, hasta 50 por petición, y búsquedas por
 * país (`pais`) o ciudad (`ciudad`). /v1/hora/zonas lista las zonas disponibles.
 */

export const MAXIMO_ZONAS_HORA = 50;
export const camposHora = ['zona', 'nombre', 'ciudad', 'pais', 'fechaHora', 'fecha', 'hora', 'desplazamientoUtc', 'diaSemana'] as const;

const patronZona = /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){0,2}$/;
const patronPais = /^[A-Za-z]{2}$/;

export const esquemaConsultaHora = z.strictObject({
  zonas: z
    .string()
    .max(1500)
    // Las zonas IANA son sensibles a mayúsculas; solo se quitan espacios y duplicados.
    .transform((texto) => [...new Set(texto.split(',').map((v) => v.trim()))])
    .pipe(z.array(z.string().regex(patronZona)).min(1).max(MAXIMO_ZONAS_HORA))
    .optional()
    .meta({ description: `Zonas IANA separadas por comas (máximo ${MAXIMO_ZONAS_HORA}). Si no indicas zonas, ciudad ni país, se devuelve UTC.`, example: 'America/Havana,Europe/Madrid' }),
  ciudad: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .optional()
    .meta({ description: 'Ciudad (nombre en español o en el idioma local, sin importar acentos). Se suma a las zonas pedidas; con `pais` solo busca en ese país.', example: 'Miami' }),
  pais: z
    .string()
    .regex(patronPais)
    .transform((v) => v.toUpperCase())
    .optional()
    .meta({ description: 'País ISO 3166-1 alfa-2. Sin `ciudad`, devuelve todas las zonas horarias del país.', example: 'CU' }),
  campos: listaCsv(camposHora, camposHora.length)
    .optional()
    .meta({ description: `Campos de datos a devolver, separados por comas: ${camposHora.join(', ')}. Siempre se incluye zona.` }),
});

export const esquemaHoraZona = z.object({
  zona: z.string(),
  /** Nombre en español de la zona (ciudad de referencia), si se conoce. */
  nombre: z.string(),
  /** Ciudad con la que se encontró la zona (solo cuando se busca por `ciudad`). */
  ciudad: z.string(),
  /** País ISO 3166-1 alfa-2 de la zona; vacío en UTC. */
  pais: z.string(),
  fechaHora: z.iso.datetime({ offset: true }),
  fecha: z.iso.date(),
  hora: z.iso.time(),
  desplazamientoUtc: z.string().regex(/^[+-]\d{2}:\d{2}$/),
  diaSemana: z.enum(['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']),
});
export type HoraZona = z.infer<typeof esquemaHoraZona>;

export const esquemaDatosHora = z.array(esquemaHoraZona.partial().required({ zona: true }));

/** /v1/hora/zonas: catálogo de zonas con nombre en español y país, paginado. */
export const esquemaConsultaZonasHora = z.strictObject({
  pais: z.string().regex(patronPais).transform((v) => v.toUpperCase()).optional().meta({ description: 'País ISO 3166-1 alfa-2.', example: 'US' }),
  q: z.string().trim().min(2).max(40).optional().meta({ description: 'Texto contenido en la zona o en su nombre en español (sin importar acentos).', example: 'habana' }),
  cantidad: enteroTexto(1, 50).optional().meta({ description: 'Resultados por página (1–50). Por defecto 50.', example: '20' }),
  pagina: enteroTexto(1, 10).optional().meta({ description: 'Página (1–10). Por defecto 1.', example: '1' }),
});

export const esquemaZonaHora = z.object({
  zona: z.string(),
  nombre: z.string(),
  pais: z.string(),
  paisNombre: z.string(),
});
export const esquemaDatosZonasHora = z.array(esquemaZonaHora);
