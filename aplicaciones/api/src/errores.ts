import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { CodigoError, RespuestaError } from '@maninhood/contratos';

/** Construye una respuesta de error con el sobre público de 04-CONTRATO-REST. */
export function responderError(
  c: Context,
  estadoHttp: ContentfulStatusCode,
  codigo: CodigoError,
  mensaje: string,
): Response {
  const cuerpo: RespuestaError = {
    exito: false,
    error: { codigo, mensaje },
    metadatos: { version: '1', idPeticion: c.get('idPeticion') ?? 'desconocido' },
  };
  return c.json(cuerpo, estadoHttp);
}
