import { z } from 'zod';
import { esquemaInstantanea, listaCsv } from '../comunes.ts';

/**
 * /v1/divisas: tipos de cambio de referencia. Mercados: «oficial-cuba» (por defecto;
 * tasas del Banco Central de Cuba frente al CUP), «informal-cuba» (referencia informal que
 * publica CiberCuba: USD, EUR y MLC en CUP; NO es una tasa oficial) e «internacional»
 * (referencia EUR, sin fuente aprobada: 503 si se pide). Sin `mercado` la respuesta reúne todas
 * las tasas del día de los mercados de Cuba con fuente activa; cada fila lleva su `mercado` y
 * su `tipo`, así que lo oficial y lo informal nunca se confunden.
 */

// Monedas de los tipos de referencia del BCE (lista de 2026, sin BGN tras el euro
// en Bulgaria). UYU y CUP NO están: requieren otra fuente autorizada.
export const monedasInternacionales = [
  'AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'EUR', 'GBP', 'HKD', 'HUF', 'IDR', 'ILS', 'INR', 'ISK',
  'JPY', 'KRW', 'MXN', 'MYR', 'NOK', 'NZD', 'PHP', 'PLN', 'RON', 'SEK', 'SGD', 'THB', 'TRY', 'USD', 'ZAR',
] as const;
/** Las 13 monedas que publica el BCC (cada una vale tantos CUP por unidad). */
export const monedasBcc = ['USD', 'EUR', 'CAD', 'RUB', 'MXN', 'CNY', 'GBP', 'JPY', 'CHF', 'AUD', 'SEK', 'NOK', 'DKK'] as const;
export const mercadosDivisas = ['internacional', 'oficial-cuba', 'informal-cuba'] as const;
/** Monedas del mercado informal. MLC no es un código ISO 4217: se admite solo aquí. */
export const monedasInformales = ['USD', 'EUR', 'MLC'] as const;
/** Nombres de las tres tasas tal como las publica el BCC (oficial, pública y especial). */
export const tiposTasaCuba = ['oficial', 'publica', 'especial'] as const;
/** Todos los tipos de tasa que puede llevar una fila; «informal» es exclusivo de informal-cuba. */
export const tiposTasaDivisas = [...tiposTasaCuba, 'informal'] as const;
export const camposDivisas = ['base', 'moneda', 'tasa', 'fecha', 'mercado', 'tipo'] as const;

const codigoIso = z
  .string()
  .regex(/^[A-Za-z]{3}$/)
  .transform((v) => v.toUpperCase());

export const esquemaConsultaDivisas = z.strictObject({
  base: codigoIso.optional().meta({ description: 'Moneda base ISO 4217 (en informal-cuba también MLC). En los mercados de Cuba, moneda extranjera (por defecto todas las que publique cada mercado); en internacional, por defecto EUR. Sin mercado filtra en ambos mercados de Cuba.', example: 'USD' }),
  monedas: z
    .string()
    .max(80)
    .transform((texto) => [...new Set(texto.split(',').map((v) => v.trim().toUpperCase()))].sort())
    .pipe(z.array(z.string().regex(/^[A-Z]{3}$/)).min(1).max(10))
    .optional()
    .meta({ description: 'Monedas destino ISO 4217 separadas por comas (máximo 10). En oficial-cuba solo se admite CUP. Por defecto todas.', example: 'USD,MXN' }),
  mercado: z.enum(mercadosDivisas).optional().meta({
    description: 'Mercado: oficial-cuba, informal-cuba (referencia informal publicada por CiberCuba, no oficial; base USD, EUR o MLC) o internacional (sin fuente aprobada: responde 503 DATOS_NO_DISPONIBLES). Sin mercado se devuelven juntas todas las tasas de oficial-cuba e informal-cuba (no internacional); cada fila indica su mercado y su tipo. En los mercados de Cuba, base es la moneda extranjera y el resultado son CUP por unidad.',
  }),
  tipo: z.enum(tiposTasaDivisas).optional().meta({ description: 'oficial, publica o especial (oficial-cuba) o informal (informal-cuba); por defecto todos los de los mercados consultados.' }),
  campos: listaCsv(camposDivisas, camposDivisas.length)
    .optional()
    .meta({ description: `Campos a devolver: ${camposDivisas.join(', ')}. Siempre se incluye moneda.` }),
});

export const esquemaTasa = z.object({
  base: z.string().length(3),
  moneda: z.string().length(3),
  tasa: z.number().positive(),
  fecha: z.iso.date(),
  mercado: z.enum(mercadosDivisas),
  /** En oficial-cuba: oficial, publica o especial; en informal-cuba: informal. */
  tipo: z.enum(tiposTasaDivisas).optional(),
});
export const esquemaDatosDivisas = z.array(esquemaTasa.partial().required({ moneda: true }));

/** Instantánea: tasas respecto al EUR de una fecha de publicación. */
export const esquemaInstantaneaDivisas = esquemaInstantanea(
  'divisas',
  z.object({
    fecha: z.iso.date(),
    // Parcial: una moneda puede faltar en una publicación (se avisa en metadatos).
    tasasEur: z.partialRecord(z.enum(monedasInternacionales), z.number().positive()),
  }),
);
export type InstantaneaDivisas = z.infer<typeof esquemaInstantaneaDivisas>;

/** Instantánea de oficial-cuba: por moneda, CUP por unidad según cada tasa del BCC (alguna puede faltar). */
const tasaCuba = z.number().positive().max(1_000_000);
export const esquemaInstantaneaDivisasCuba = esquemaInstantanea(
  'divisas',
  z.object({
    fecha: z.iso.date(),
    tasas: z.partialRecord(z.enum(monedasBcc), z.object({ oficial: tasaCuba.optional(), publica: tasaCuba.optional(), especial: tasaCuba.optional() })),
  }),
);
export type InstantaneaDivisasCuba = z.infer<typeof esquemaInstantaneaDivisasCuba>;

/**
 * Instantánea de informal-cuba: CUP por unidad de USD, EUR y MLC según la página de CiberCuba.
 * `fecha` es la que declara la fuente (día de Cuba); la hora exacta va en fechaActualizacion.
 */
const tasaInformal = z.number().positive().max(1_000_000);
export const esquemaInstantaneaDivisasInformal = esquemaInstantanea(
  'divisas',
  z.object({
    fecha: z.iso.date(),
    tasas: z.partialRecord(z.enum(monedasInformales), tasaInformal),
  }),
);
export type InstantaneaDivisasInformal = z.infer<typeof esquemaInstantaneaDivisasInformal>;

/**
 * Fuentes cuya retirada (rechazar o pausar desde /admin) debe dejar de servir su segmento
 * AL INSTANTE: la API pública solo lee KV, así que la administración borra la instantánea.
 */
export const segmentoRetirablePorFuente: Readonly<Record<string, { servicio: string; segmentos: readonly string[] }>> = {
  'cibercuba-cambio-informal': { servicio: 'divisas', segmentos: ['informal-cuba'] },
  // Marcadores: una sola instantánea con todas las competiciones; retirar una fuente la borra y el colector la rehace con las que sigan aprobadas.
  'openligadb-marcadores': { servicio: 'marcadores', segmentos: ['partidos'] },
  'balldontlie-marcadores': { servicio: 'marcadores', segmentos: ['partidos'] },
  // Béisbol cubano: cuatro instantáneas (posiciones y tres grupos de estadísticas).
  'zonadestrike-beisbol': { servicio: 'beisbol-cubano', segmentos: ['posiciones', 'bateo', 'pitcheo', 'fildeo'] },
};
