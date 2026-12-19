import { z } from 'zod';
import { categoriasNoticias } from '../servicios/noticias.ts';

/**
 * Registro de fuentes de recopilación (feeds RSS/Atom/JSON Feed) y reglas de
 * clasificación. Se gestionan desde la administración y viven en D1. Una fuente
 * solo alimenta ediciones publicadas cuando su estado es «aprobado».
 */

export const estadosFuenteNoticias = ['pendiente', 'aprobado', 'rechazado', 'pausado'] as const;
export const formatosFeed = ['auto', 'rss', 'atom', 'jsonfeed'] as const;
/** Uso permitido según los términos de la fuente. Nunca se guarda el artículo completo. */
export const usosPermitidos = ['titular_enlace', 'titular_enlace_resumen'] as const;
/** Veredicto prudente de la revisión de términos (no es un permiso legal). */
export const recomendacionesFuente = ['recomendada', 'con_reservas', 'no_recomendada'] as const;
export const estadosRobots = ['sin_comprobar', 'permitido', 'bloqueado', 'error'] as const;

export const patronIdFuente = /^[a-z0-9][a-z0-9-]{1,39}$/;
const slug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/);

/**
 * URL de feed admitida: HTTPS, puerto estándar, sin credenciales y con nombre de
 * host público (ni IP literal ni nombres locales). Es la primera barrera contra
 * SSRF; el recolector vuelve a comprobarla antes de cada lectura.
 */
export function motivoUrlNoPermitida(texto: string): string | null {
  let url: URL;
  try {
    url = new URL(texto);
  } catch {
    return 'URL no válida.';
  }
  if (url.protocol !== 'https:') return 'Solo se admiten URLs HTTPS.';
  if (url.username || url.password) return 'La URL no puede llevar credenciales.';
  if (url.port && url.port !== '443') return 'Solo se admite el puerto estándar 443.';
  const host = url.hostname.toLowerCase();
  if (/^\[|^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return 'No se admiten direcciones IP, solo nombres de dominio.';
  if (!host.includes('.') || /(^|\.)(localhost|local|internal|lan|home|arpa)$/.test(host)) return 'El host no es un dominio público.';
  return null;
}

const urlFeed = z
  .string()
  .trim()
  .max(500)
  .superRefine((valor, ctx) => {
    const motivo = motivoUrlNoPermitida(valor);
    if (motivo) ctx.addIssue({ code: 'custom', message: motivo });
  });

export const esquemaDatosFuenteNoticias = z.object({
  nombre: z.string().trim().min(1).max(120),
  editor: z.string().trim().min(1).max(160),
  urlFeed,
  urlSitio: z.url({ protocol: /^https?$/ }).max(300),
  urlTerminos: z.url({ protocol: /^https?$/ }).max(300).nullable(),
  formato: z.enum(formatosFeed),
  idioma: z.string().regex(/^[a-z]{2}$/),
  /** Pistas de categoría: la fuente las aporta a todos sus elementos. */
  categorias: z.array(z.enum(categoriasNoticias)).max(4),
  etiquetas: z.array(slug).max(6),
  usoPermitido: z.enum(usosPermitidos),
  /** Solo si los términos permiten reutilizar la imagen que trae el feed. */
  permiteImagen: z.boolean(),
  frecuenciaMinutos: z.int().min(30).max(1440),
  /** Lo que dicen los términos (resumen del operador) y la evidencia revisada. */
  notasTerminos: z.string().trim().max(2000),
});
export type DatosFuenteNoticias = z.infer<typeof esquemaDatosFuenteNoticias>;

export const esquemaFuenteNoticias = esquemaDatosFuenteNoticias.extend({
  id: z.string().regex(patronIdFuente),
  estado: z.enum(estadosFuenteNoticias),
  /** Fuente de ejemplo servida desde fixtures; solo válida en MODO local. */
  esEjemplo: z.boolean(),
  /** Revisión de términos ya hecha: veredicto y fecha (null = sin revisar). */
  recomendacion: z.enum(recomendacionesFuente).nullable().default(null),
  terminosVerificadosEn: z.string().nullable().default(null),
  robots: z.enum(estadosRobots),
  robotsComprobadoEn: z.iso.datetime().nullable(),
  ultimaLecturaEn: z.iso.datetime().nullable(),
  actualizadoEn: z.iso.datetime(),
});
export type FuenteNoticias = z.infer<typeof esquemaFuenteNoticias>;

export const tiposRegla = ['palabra', 'fuente', 'exclusion'] as const;

/**
 * Regla transparente de clasificación (sin IA de pago):
 * - palabra: alternativas separadas por «|» que se buscan en titular y resumen
 *   como palabra completa, sin distinguir tildes ni mayúsculas; un «*» final
 *   admite cualquier terminación (deportaci* → deportación, deportados…).
 *   Suma `peso` a la categoría y, si la hay, añade la etiqueta.
 * - fuente: el valor es el id de una fuente; todas sus noticias suman a la categoría.
 * - exclusion: alternativas como en «palabra»; el titular que coincida se descarta.
 * No se admiten expresiones regulares libres: evita ReDoS con datos no confiables.
 */
export const esquemaDatosRegla = z
  .object({
    tipo: z.enum(tiposRegla),
    valor: z
      .string()
      .trim()
      .min(2)
      .max(300)
      .regex(/^[\p{L}\p{N} '.\-|*]+$/u, 'Solo letras, números, espacios, «|» y «*» final.'),
    categoria: z.enum(categoriasNoticias).nullable(),
    etiqueta: slug.nullable(),
    peso: z.int().min(1).max(10),
    activa: z.boolean(),
  })
  .refine((r) => r.tipo === 'exclusion' || r.categoria !== null, { message: 'La regla necesita una categoría.', path: ['categoria'] });
export type DatosRegla = z.infer<typeof esquemaDatosRegla>;
export const esquemaRegla = z.object({ id: z.string(), ...esquemaDatosRegla.shape });
export type Regla = z.infer<typeof esquemaRegla>;
