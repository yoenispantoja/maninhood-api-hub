import { z } from 'zod';

/**
 * Respuesta de /estado: comprobación de vida del Worker. No expone datos de
 * servicios ni consulta almacenamiento, por eso no requiere clave.
 */
export const esquemaRespuestaEstado = z.object({
  exito: z.literal(true),
  datos: z.object({
    servicio: z.literal('maninhood-api-hub'),
    entorno: z.enum(['local', 'staging', 'produccion']),
    version: z.string(),
    fecha: z.iso.datetime(),
  }),
});

export type RespuestaEstado = z.infer<typeof esquemaRespuestaEstado>;
