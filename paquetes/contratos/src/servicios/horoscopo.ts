import { z } from 'zod';
import { listaCsv } from '../comunes.ts';

/**
 * /v1/horoscopo: texto diario por signo, de redacción propia y etiquetado como
 * entretenimiento. Se compone en local combinando fragmentos del proyecto; no
 * hay proveedor, recolección ni escritura en KV.
 */

export const signosHoroscopo = ['aries', 'tauro', 'geminis', 'cancer', 'leo', 'virgo', 'libra', 'escorpio', 'sagitario', 'capricornio', 'acuario', 'piscis'] as const;
export const elementosHoroscopo = ['fuego', 'tierra', 'aire', 'agua'] as const;
export const camposHoroscopo = ['signo', 'nombre', 'simbolo', 'fechas', 'elemento', 'fecha', 'texto', 'amor', 'trabajo', 'animo', 'consejo', 'color'] as const;

/** Ventana de fechas admitida respecto a hoy (hora de Cuba): una semana atrás y mañana. */
export const DIAS_ATRAS_HOROSCOPO = 7;
export const DIAS_ADELANTE_HOROSCOPO = 1;

/** Aviso que acompaña siempre a la respuesta (metadatos.advertencias). */
export const AVISO_HOROSCOPO = 'Contenido de entretenimiento de redacción propia; no es una predicción ni un consejo profesional.';

export const esquemaConsultaHoroscopo = z.strictObject({
  signo: z
    .string()
    .max(20)
    // «Géminis» y «geminis» son el mismo signo: se quitan acentos y mayúsculas antes de validar.
    .transform((v) => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase())
    .pipe(z.enum(signosHoroscopo))
    .optional()
    .meta({ description: 'Signo del zodiaco, sin acentos: aries, tauro, geminis, cancer, leo, virgo, libra, escorpio, sagitario, capricornio, acuario o piscis. Sin signo se devuelven los doce.', example: 'cancer' }),
  // Forma validada aquí; que sea un día real y esté en la ventana da 422 FECHA_NO_ADMITIDA en el servicio.
  fecha: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .meta({ description: `Día (AAAA-MM-DD, hora de Cuba). Por defecto hoy; se admite desde ${DIAS_ATRAS_HOROSCOPO} días atrás hasta ${DIAS_ADELANTE_HOROSCOPO} día después de hoy.`, example: '2026-12-21' }),
  campos: listaCsv(camposHoroscopo, camposHoroscopo.length)
    .optional()
    .meta({ description: `Campos a devolver, separados por comas: ${camposHoroscopo.join(', ')}. Siempre se incluye signo.` }),
});

export const esquemaHoroscopo = z.object({
  signo: z.enum(signosHoroscopo),
  nombre: z.string(),
  /** Símbolo Unicode del signo (♈…♓). */
  simbolo: z.string(),
  /** Rango de fechas del signo, en texto («21 de marzo – 19 de abril»). */
  fechas: z.string(),
  elemento: z.enum(elementosHoroscopo),
  fecha: z.iso.date(),
  /** Tres frases de redacción propia. */
  texto: z.string(),
  amor: z.string(),
  trabajo: z.string(),
  animo: z.string(),
  consejo: z.string(),
  color: z.string(),
});
export type Horoscopo = z.infer<typeof esquemaHoroscopo>;

export const esquemaDatosHoroscopo = z.array(esquemaHoroscopo.partial().required({ signo: true }));
