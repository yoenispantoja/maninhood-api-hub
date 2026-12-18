import { z } from 'zod';
import { esquemaFuente, parametroCantidad, parametroPagina, enteroTexto, listaCsv } from '../comunes.ts';

/** /v1/efemerides: acontecimientos de un día del año, servidos desde instantánea. */

export const categoriasEfemerides = ['historia', 'ciencia', 'cultura', 'deporte'] as const;
export const camposEfemerides = ['anio', 'titulo', 'descripcion', 'categoria'] as const;

export const esquemaConsultaEfemerides = z.strictObject({
  dia: enteroTexto(1, 31).meta({ description: 'Día del mes (1–31).', example: '22' }),
  mes: enteroTexto(1, 12).meta({ description: 'Mes (1–12).', example: '7' }),
  categoria: z.enum(categoriasEfemerides).optional().meta({ description: 'Filtra por categoría.' }),
  cantidad: parametroCantidad.optional().meta({ description: 'Elementos por página (1–50, por defecto 10).' }),
  pagina: parametroPagina.optional().meta({ description: 'Página (1–10).' }),
  campos: listaCsv(camposEfemerides, camposEfemerides.length)
    .optional()
    .meta({ description: `Campos a devolver: ${camposEfemerides.join(', ')}. Siempre se incluye anio.` }),
});

export const esquemaEfemeride = z.object({
  anio: z.int(),
  titulo: z.string().max(200),
  descripcion: z.string().max(1000),
  categoria: z.enum(categoriasEfemerides),
});
export type Efemeride = z.infer<typeof esquemaEfemeride>;

export const esquemaDatosEfemerides = z.array(esquemaEfemeride.partial().required({ anio: true }));

/**
 * Instantánea privada guardada en KV (`datos:1:efemerides:MM-DD`). La escriben
 * los recolectores; la API solo la lee. esFixture marca datos de prueba.
 */
export const esquemaInstantaneaEfemerides = z.object({
  version: z.literal(1),
  servicio: z.literal('efemerides'),
  segmento: z.string().regex(/^\d{2}-\d{2}$/),
  versionDatos: z.string().min(1),
  fechaActualizacion: z.iso.datetime({ offset: true }),
  fechaCaducidad: z.iso.datetime({ offset: true }),
  fechaLimite: z.iso.datetime({ offset: true }),
  esFixture: z.boolean(),
  fuentes: z.array(esquemaFuente).min(1),
  datos: z.array(esquemaEfemeride).max(366),
});
export type InstantaneaEfemerides = z.infer<typeof esquemaInstantaneaEfemerides>;
