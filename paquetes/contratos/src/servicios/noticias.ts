import { z } from 'zod';
import { esquemaInstantanea, listaCsv, parametroCantidad, parametroPagina } from '../comunes.ts';

/**
 * /v1/noticias: una sola edición de titulares recopilados de fuentes aprobadas
 * (03-CATALOGO: un servicio de noticias, sin endpoints por país). Solo titular,
 * resumen breve del propio feed, enlace al original y atribución: nunca el
 * artículo completo ni imágenes sin permiso.
 */

// Categorías temáticas (no países): el contexto geográfico va en etiquetas (espana, uruguay, miami…).
export const categoriasNoticias = ['cuba', 'migracion', 'deportes', 'internacional', 'economia', 'tecnologia', 'cultura', 'farandula', 'ciencia', 'salud', 'general'] as const;
export type CategoriaNoticia = (typeof categoriasNoticias)[number];
/** Segmentos publicados en KV: la portada (todas) y uno por categoría. */
export const segmentosNoticias = ['portada', ...categoriasNoticias] as const;
export const camposNoticias = ['id', 'titulo', 'resumen', 'enlace', 'fuente', 'fechaPublicacion', 'categorias', 'etiquetas', 'idioma', 'imagen', 'frescura'] as const;

export const MAX_TITULO = 240;
export const MAX_RESUMEN = 280;
export const MAX_NOTICIAS_SEGMENTO = 150;

const slug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/);

export const esquemaConsultaNoticias = z.strictObject({
  categoria: z.enum(categoriasNoticias).optional().meta({ description: 'Categoría. Sin ella se devuelve la portada (todas).', example: 'deportes' }),
  fuente: slug.optional().meta({ description: 'Identificador de la fuente (ver campo fuente.id).', example: 'jit' }),
  etiqueta: slug.optional().meta({ description: 'Etiqueta temática, p. ej. beisbol.', example: 'beisbol' }),
  fecha: z.iso.date().optional().meta({ description: 'Día de publicación (AAAA-MM-DD, UTC).', example: '2026-12-18' }),
  q: z.string().trim().min(2).max(60).optional().meta({ description: 'Texto a buscar en titular y resumen (sin distinguir tildes).', example: 'serie nacional' }),
  cantidad: parametroCantidad.optional().meta({ description: 'Elementos por página (1–50, por defecto 20).' }),
  pagina: parametroPagina.optional().meta({ description: 'Página (1–10).' }),
  campos: listaCsv(camposNoticias, camposNoticias.length)
    .optional()
    .meta({ description: `Campos a devolver: ${camposNoticias.join(', ')}. Siempre se incluyen id y enlace.` }),
});

export const esquemaFuenteNoticia = z.object({
  id: slug,
  nombre: z.string().min(1).max(120),
  enlace: z.url({ protocol: /^https?$/ }),
});

/** Elemento normalizado tal como se guarda en la instantánea (sin frescura, que se calcula al servir). */
export const esquemaNoticia = z.object({
  id: z.string().regex(/^[a-f0-9]{16,64}$/),
  titulo: z.string().min(1).max(MAX_TITULO + 1),
  resumen: z.string().max(MAX_RESUMEN + 1).nullable(),
  enlace: z.url({ protocol: /^https?$/ }).max(2000),
  fuente: esquemaFuenteNoticia,
  fechaPublicacion: z.iso.datetime(),
  categorias: z.array(z.enum(categoriasNoticias)).min(1).max(4),
  etiquetas: z.array(slug).max(8),
  idioma: z.string().regex(/^[a-z]{2}$/),
  imagen: z.url({ protocol: /^https$/ }).max(2000).nullable(),
});
export type Noticia = z.infer<typeof esquemaNoticia>;

export const esquemaNoticiaPublica = esquemaNoticia.extend({
  /** 1 = recién publicada; decae con la antigüedad (vida media de 12 h). */
  frescura: z.number().min(0).max(1),
});
export const esquemaDatosNoticias = z.array(esquemaNoticiaPublica.partial().required({ id: true, enlace: true }));

export const esquemaInstantaneaNoticias = esquemaInstantanea('noticias', z.array(esquemaNoticia).max(MAX_NOTICIAS_SEGMENTO));
export type InstantaneaNoticias = z.infer<typeof esquemaInstantaneaNoticias>;

/** Frescura transparente: decaimiento exponencial con vida media de 12 horas. */
export function frescuraNoticia(fechaPublicacion: string, ahora: Date): number {
  const horas = Math.max(0, (ahora.getTime() - Date.parse(fechaPublicacion)) / 3_600_000);
  return Math.round(0.5 ** (horas / 12) * 100) / 100;
}
