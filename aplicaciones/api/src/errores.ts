import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { CodigoError, RespuestaError } from '@maninhood/contratos';

/** Construye una respuesta de error con el sobre público de 04-CONTRATO-REST. */
export function responderError(
  c: Context,
  estadoHttp: ContentfulStatusCode,
  codigo: CodigoError,
  mensaje: string,
  servicio?: string,
): Response {
  const cuerpo: RespuestaError = {
    exito: false,
    error: { codigo, mensaje },
    metadatos: { ...(servicio && { servicio }), version: '1', idPeticion: c.get('idPeticion') ?? 'desconocido' },
  };
  c.header('Cache-Control', 'no-store');
  return c.json(cuerpo, estadoHttp);
}
