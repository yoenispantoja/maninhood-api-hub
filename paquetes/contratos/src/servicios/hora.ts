import { z } from 'zod';
import { listaCsv } from '../comunes.ts';

/** /v1/hora: hora actual por zona IANA, calculada localmente (sin proveedor). */

export const camposHora = ['zona', 'fechaHora', 'fecha', 'hora', 'desplazamientoUtc', 'diaSemana'] as const;

export const esquemaConsultaHora = z.strictObject({
  zonas: z
    .string()
    .max(200)
    // Las zonas IANA son sensibles a mayúsculas; solo se quitan espacios y duplicados.
    .transform((texto) => [...new Set(texto.split(',').map((v) => v.trim()))])
    .pipe(z.array(z.string().regex(/^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){0,2}$/)).min(1).max(4))
    .optional()
    .meta({ description: 'Zonas IANA separadas por comas (máximo 4). Por defecto UTC.', example: 'America/Havana,Europe/Madrid' }),
  campos: listaCsv(camposHora, camposHora.length)
    .optional()
    .meta({ description: `Campos de datos a devolver, separados por comas: ${camposHora.join(', ')}. Siempre se incluye zona.` }),
});

export const esquemaHoraZona = z.object({
  zona: z.string(),
  fechaHora: z.iso.datetime({ offset: true }),
  fecha: z.iso.date(),
  hora: z.iso.time(),
  desplazamientoUtc: z.string().regex(/^[+-]\d{2}:\d{2}$/),
  diaSemana: z.enum(['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']),
});
export type HoraZona = z.infer<typeof esquemaHoraZona>;

export const esquemaDatosHora = z.array(esquemaHoraZona.partial().required({ zona: true }));
