import { z } from 'zod';
import { esquemaInstantanea, parametroCantidad, parametroPagina, enteroTexto, listaCsv } from '../comunes.ts';

/** /v1/efemerides: acontecimientos, nacimientos, fallecimientos y hechos de Cuba de un día del año, servidos desde instantánea. */

export const tiposEfemerides = ['destacadas', 'acontecimientos', 'nacimientos', 'fallecimientos', 'cuba'] as const;
export const categoriasEfemerides = ['historia', 'ciencia', 'cultura', 'deporte'] as const;
export const camposEfemerides = ['anio', 'tipo', 'titulo', 'descripcion', 'categoria', 'enlace'] as const;

export const esquemaConsultaEfemerides = z.strictObject({
  dia: enteroTexto(1, 31).meta({ description: 'Día del mes (1–31).', example: '22' }),
  mes: enteroTexto(1, 12).meta({ description: 'Mes (1–12).', example: '7' }),
  tipo: z.enum(tiposEfemerides).optional().meta({
    description: 'Lista a devolver (por defecto destacadas): destacadas (selección de la portada de Wikipedia), acontecimientos, nacimientos, fallecimientos o cuba.',
  }),
  categoria: z.enum(categoriasEfemerides).optional().meta({ description: 'Filtra por categoría.' }),
  cantidad: parametroCantidad.optional().meta({ description: 'Elementos por página (1–50, por defecto 10).' }),
  pagina: parametroPagina.optional().meta({ description: 'Página (1–10).' }),
  campos: listaCsv(camposEfemerides, camposEfemerides.length)
    .optional()
    .meta({ description: `Campos a devolver: ${camposEfemerides.join(', ')}. Siempre se incluye anio.` }),
});

export const esquemaEfemeride = z.object({
  anio: z.int(),
  tipo: z.enum(tiposEfemerides),
  /** Nombre de la persona o entidad principal. */
  titulo: z.string().max(200),
  /** Una sola línea legible, sin el año: «Nace Srinivasa Ramanujan, matemático autodidacta indio.» */
  descripcion: z.string().max(400),
  categoria: z.enum(categoriasEfemerides),
  /** Artículo de origen (Wikipedia): la licencia CC BY-SA exige enlazar a la fuente. Ausente en los hechos de Cuba de redacción propia. */
  enlace: z.url({ protocol: /^https$/ }).max(300).optional(),
});
export type Efemeride = z.infer<typeof esquemaEfemeride>;

export const esquemaDatosEfemerides = z.array(esquemaEfemeride.partial().required({ anio: true }));

export const esquemaInstantaneaEfemerides = esquemaInstantanea('efemerides', z.array(esquemaEfemeride).max(366));
/** Calendario precargado de un mes (segmento mes-MM): respaldo de los días que el colector diario aún no ha tocado. */
export const esquemaMesEfemerides = esquemaInstantanea('efemerides', z.unknown())
  .omit({ datos: true })
  .extend({ dias: z.record(z.string().regex(/^\d{2}$/), z.unknown()) });
export type InstantaneaEfemerides = z.infer<typeof esquemaInstantaneaEfemerides>;
