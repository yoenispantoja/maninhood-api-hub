import { z } from 'zod';
import { enteroTexto, listaCsv } from '../comunes.ts';

/**
 * /v1/codigos-postales: códigos postales de GeoNames por país, repartidos en KV por
 * país y prefijo de 2 caracteres. Sin proveedor: lee solo la partición pedida.
 */

/** Países cargados. Añadir uno exige ampliar scripts/geo/construir-codigos-postales.ts y verificar su licencia. */
export const paisesCodigosPostales = ['AR', 'CO', 'ES', 'MX', 'US', 'UY'] as const;
export const camposCodigoPostal = ['pais', 'codigo', 'lugar', 'region', 'subregion', 'latitud', 'longitud'] as const;

export const esquemaConsultaCodigosPostales = z.strictObject({
  pais: z
    .string()
    .transform((v) => v.toUpperCase())
    .pipe(z.enum(paisesCodigosPostales))
    .meta({ description: `País ISO 3166-1 alfa-2. Disponibles: ${paisesCodigosPostales.join(', ')}.`, example: 'ES' }),
  codigo: z
    .string()
    .regex(/^[A-Za-z0-9]{2,10}$/)
    .transform((v) => v.toUpperCase())
    .meta({ description: 'Código postal o su comienzo (mínimo 2 caracteres).', example: '280' }),
  q: z.string().trim().min(2).max(60).optional().meta({ description: 'Texto contenido en el nombre del lugar (sin importar acentos ni mayúsculas), dentro de los códigos que empiezan por `codigo`.', example: 'chamberi' }),
  campos: listaCsv(camposCodigoPostal, camposCodigoPostal.length)
    .optional()
    .meta({ description: `Campos a devolver, separados por comas: ${camposCodigoPostal.join(', ')}. Siempre se incluye codigo.` }),
  cantidad: enteroTexto(1, 50).optional().meta({ description: 'Resultados por página (1–50). Por defecto 50.', example: '20' }),
  pagina: enteroTexto(1, 10).optional().meta({ description: 'Página (1–10). Por defecto 1.', example: '1' }),
});

export const esquemaCodigoPostal = z.object({
  pais: z.string().length(2),
  codigo: z.string(),
  lugar: z.string(),
  /** Primer nivel administrativo (comunidad, estado, departamento). */
  region: z.string(),
  /** Segundo nivel (provincia, condado, municipio); vacío si GeoNames no lo da. */
  subregion: z.string(),
  latitud: z.number(),
  longitud: z.number(),
});
export const esquemaDatosCodigosPostales = z.array(esquemaCodigoPostal.partial().required({ codigo: true }));
