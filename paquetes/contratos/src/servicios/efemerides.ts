import { z } from 'zod';
import { esquemaInstantanea, parametroCantidad, parametroPagina, enteroTexto, listaCsv } from '../comunes.ts';

/** /v1/efemerides: acontecimientos de un día del año, servidos desde instantánea. */

export const categoriasEfemerides = ['historia', 'ciencia', 'cultura', 'deporte'] as const;
export const camposEfemerides = ['anio', 'titulo', 'descripcion', 'detalle', 'categoria', 'enlace'] as const;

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
  /** Contexto del artículo enlazado (primeras frases). Ausente si el artículo no aporta nada sobre el acontecimiento. */
  detalle: z.string().max(600).optional(),
  categoria: z.enum(categoriasEfemerides),
  /** Artículo de origen (Wikipedia): la licencia CC BY-SA exige enlazar a la fuente. Ausente en los datos de prueba antiguos. */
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
