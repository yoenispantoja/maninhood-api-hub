import { z } from 'zod';
import { esquemaInstantanea, listaCsv } from '../comunes.ts';

/**
 * /v1/divisas: tipos de cambio de referencia. Solo mercado «internacional» en la
 * beta; oficial/informal (CUP) quedan bloqueados hasta tener fuente autorizada.
 */

// Monedas de los tipos de referencia del BCE (lista de 2026, sin BGN tras el euro
// en Bulgaria). UYU y CUP NO están: requieren otra fuente autorizada.
export const monedasInternacionales = [
  'AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'EUR', 'GBP', 'HKD', 'HUF', 'IDR', 'ILS', 'INR', 'ISK',
  'JPY', 'KRW', 'MXN', 'MYR', 'NOK', 'NZD', 'PHP', 'PLN', 'RON', 'SEK', 'SGD', 'THB', 'TRY', 'USD', 'ZAR',
] as const;
export const mercadosDivisas = ['internacional'] as const;
export const camposDivisas = ['base', 'moneda', 'tasa', 'fecha', 'mercado'] as const;

const codigoIso = z
  .string()
  .regex(/^[A-Za-z]{3}$/)
  .transform((v) => v.toUpperCase());

export const esquemaConsultaDivisas = z.strictObject({
  base: codigoIso.optional().meta({ description: 'Moneda base ISO 4217. Por defecto EUR.', example: 'USD' }),
  monedas: z
    .string()
    .max(80)
    .transform((texto) => [...new Set(texto.split(',').map((v) => v.trim().toUpperCase()))].sort())
    .pipe(z.array(z.string().regex(/^[A-Z]{3}$/)).min(1).max(10))
    .optional()
    .meta({ description: 'Monedas destino ISO 4217 separadas por comas (máximo 10). Por defecto todas.', example: 'USD,MXN' }),
  mercado: z.enum(mercadosDivisas).optional().meta({ description: 'Mercado. En la beta solo internacional.' }),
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
