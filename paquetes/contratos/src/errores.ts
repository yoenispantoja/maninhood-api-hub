import { z } from 'zod';

/**
 * Códigos de error públicos (04-CONTRATO-REST). Son estables: un cliente puede
 * ramificar su lógica sobre ellos, así que solo se añaden, nunca se renombran.
 */
export const codigosError = [
  'PARAMETRO_NO_VALIDO',
  'CONSULTA_EXCESIVA',
  'CLAVE_NO_VALIDA',
  'SERVICIO_NO_AUTORIZADO',
  'ORIGEN_NO_AUTORIZADO',
  'SERVICIO_NO_ENCONTRADO',
  'RECURSO_NO_ENCONTRADO',
  'MONEDA_NO_ADMITIDA',
  'CIUDAD_NO_ADMITIDA',
  'FECHA_NO_ADMITIDA',
  'COMPETICION_NO_ADMITIDA',
  'ZONA_NO_ADMITIDA',
  'LIMITE_TEMPORAL',
  'CUOTA_AGOTADA',
  'LIMITE_GLOBAL',
  'DATOS_NO_DISPONIBLES',
  'SERVICIO_SUSPENDIDO',
  'CONTROL_NO_DISPONIBLE',
  'ERROR_INTERNO',
] as const;

export const esquemaCodigoError = z.enum(codigosError);
export type CodigoError = z.infer<typeof esquemaCodigoError>;

export const esquemaMetadatosError = z.object({
  servicio: z.string().optional(),
  version: z.string(),
  idPeticion: z.string(),
});

export const esquemaRespuestaError = z.object({
  exito: z.literal(false),
  error: z.object({
    codigo: esquemaCodigoError,
    mensaje: z.string(),
  }),
  metadatos: esquemaMetadatosError,
});

export type RespuestaError = z.infer<typeof esquemaRespuestaError>;
