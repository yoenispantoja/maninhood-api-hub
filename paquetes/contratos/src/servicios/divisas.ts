import { z } from 'zod';
import { esquemaInstantanea, listaCsv } from '../comunes.ts';

/**
 * /v1/divisas: tipos de cambio de referencia. Mercados: «oficial-cuba» (por defecto;
 * tasas del Banco Central de Cuba frente al CUP) e «internacional» (referencia EUR, sin
 * fuente aprobada: 503 hasta que la haya). El mercado informal sigue sin fuente permitida.
 */

// Monedas de los tipos de referencia del BCE (lista de 2026, sin BGN tras el euro
// en Bulgaria). UYU y CUP NO están: requieren otra fuente autorizada.
export const monedasInternacionales = [
  'AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'EUR', 'GBP', 'HKD', 'HUF', 'IDR', 'ILS', 'INR', 'ISK',
  'JPY', 'KRW', 'MXN', 'MYR', 'NOK', 'NZD', 'PHP', 'PLN', 'RON', 'SEK', 'SGD', 'THB', 'TRY', 'USD', 'ZAR',
] as const;
/** Las 13 monedas que publica el BCC (cada una vale tantos CUP por unidad). */
export const monedasBcc = ['USD', 'EUR', 'CAD', 'RUB', 'MXN', 'CNY', 'GBP', 'JPY', 'CHF', 'AUD', 'SEK', 'NOK', 'DKK'] as const;
export const mercadosDivisas = ['internacional', 'oficial-cuba'] as const;
/** Nombres de las tres tasas tal como las publica el BCC (oficial, pública y especial). */
export const tiposTasaCuba = ['oficial', 'publica', 'especial'] as const;
export const camposDivisas = ['base', 'moneda', 'tasa', 'fecha', 'mercado', 'tipo'] as const;

const codigoIso = z
  .string()
  .regex(/^[A-Za-z]{3}$/)
  .transform((v) => v.toUpperCase());

export const esquemaConsultaDivisas = z.strictObject({
  base: codigoIso.optional().meta({ description: 'Moneda base ISO 4217. En oficial-cuba, moneda extranjera (por defecto las 13 del BCC); en internacional, por defecto EUR.', example: 'USD' }),
  monedas: z
    .string()
    .max(80)
    .transform((texto) => [...new Set(texto.split(',').map((v) => v.trim().toUpperCase()))].sort())
    .pipe(z.array(z.string().regex(/^[A-Z]{3}$/)).min(1).max(10))
    .optional()
    .meta({ description: 'Monedas destino ISO 4217 separadas por comas (máximo 10). En oficial-cuba solo se admite CUP. Por defecto todas.', example: 'USD,MXN' }),
  mercado: z.enum(mercadosDivisas).default('oficial-cuba').meta({
    description: 'Mercado: oficial-cuba (por defecto) o internacional (sin fuente aprobada: responde 503 DATOS_NO_DISPONIBLES). En oficial-cuba, base es la moneda extranjera (por defecto las 13 del BCC) y el resultado son CUP por unidad.',
  }),
  tipo: z.enum(tiposTasaCuba).optional().meta({ description: 'Solo oficial-cuba: oficial, publica o especial (por defecto las tres).' }),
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
  /** Solo en oficial-cuba. */
  tipo: z.enum(tiposTasaCuba).optional(),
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
