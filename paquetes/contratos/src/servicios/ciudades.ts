import { z } from 'zod';
import { enteroTexto, listaCsv } from '../comunes.ts';

/**
 * /v1/ciudades: ciudades de 15 000 habitantes o más por país, calculadas
 * localmente desde un catálogo compilado con la API (GeoNames). Sin proveedor.
 * Nombres de ciudad y región en español cuando GeoNames los tiene.
 */

export const camposCiudad = ['id', 'nombre', 'nombreAscii', 'pais', 'region', 'latitud', 'longitud', 'poblacion', 'zonaHoraria', 'esCapital'] as const;
/** Sin `pais`, `q` solo recorre el índice de ciudades de este tamaño o mayor. */
export const POBLACION_INDICE_CIUDADES = 100_000;

export const esquemaConsultaCiudades = z
  .strictObject({
    pais: z
      .string()
      .regex(/^[A-Za-z]{2}$/)
      .transform((v) => v.toUpperCase())
      .optional()
      .meta({ description: 'País ISO 3166-1 alfa-2. Obligatorio salvo que se indique `q`.', example: 'CU' }),
    q: z
      .string()
      .trim()
      .min(2)
      .max(60)
      .optional()
      .meta({ description: `Prefijo del nombre (sin importar acentos, mayúsculas ni el artículo inicial: «habana» encuentra «La Habana»). También acepta el nombre anterior de GeoNames («Havana»). Sin \`pais\` (mínimo 3 letras) solo busca entre las ciudades de ${POBLACION_INDICE_CIUDADES.toLocaleString('es-ES')} habitantes o más.`, example: 'santi' }),
    region: z.string().trim().min(2).max(60).optional().meta({ description: 'Nombre de la región o provincia (sin importar acentos ni el artículo inicial), tal como lo devuelve el campo `region`; también acepta la forma anterior de GeoNames («Havana»).', example: 'La Habana' }),
    poblacionMinima: z
      .string()
      .regex(/^\d{1,9}$/)
      .transform(Number)
      .optional()
      .meta({ description: 'Población mínima en habitantes.', example: '100000' }),
    campos: listaCsv(camposCiudad, camposCiudad.length)
      .optional()
      .meta({ description: `Campos a devolver, separados por comas: ${camposCiudad.join(', ')}. Siempre se incluye id.` }),
    cantidad: enteroTexto(1, 50).optional().meta({ description: 'Resultados por página (1–50). Por defecto 50.', example: '20' }),
    pagina: enteroTexto(1, 10).optional().meta({ description: 'Página (1–10). Por defecto 1.', example: '1' }),
  })
  .refine((c) => c.pais !== undefined || (c.q !== undefined && c.q.length >= 3), { message: 'Indica `pais` o una búsqueda `q` de al menos 3 letras.' });

export const esquemaCiudad = z.object({
  id: z.int(),
  nombre: z.string(),
  nombreAscii: z.string(),
  pais: z.string().length(2),
  /** Nombre de la región (admin1 de GeoNames) en español si existe, o su código si no hay nombre. */
  region: z.string(),
  latitud: z.number(),
  longitud: z.number(),
  poblacion: z.int().min(0),
  zonaHoraria: z.string(),
  esCapital: z.boolean(),
});
export const esquemaDatosCiudades = z.array(esquemaCiudad.partial().required({ id: true }));
