import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { z } from 'zod';

/**
 * Respuestas de /admin/v1. No forman parte del contrato público (sus códigos no
 * están en codigosError): solo los consume el panel de administración.
 */
export function errorAdmin(c: Context, estado: ContentfulStatusCode, codigo: string, mensaje: string, detalles?: unknown): Response {
  c.header('Cache-Control', 'no-store');
  return c.json({ exito: false, error: { codigo, mensaje, ...(detalles !== undefined && { detalles }) } }, estado);
}

export function okAdmin(c: Context, datos: unknown, estado: ContentfulStatusCode = 200): Response {
  c.header('Cache-Control', 'no-store');
  return c.json({ exito: true, datos }, estado);
}

const MAX_CUERPO = 64 * 1024;

/** Lee y valida el cuerpo JSON. Devuelve los datos o una respuesta de error lista. */
export async function leerCuerpo<T extends z.ZodType>(c: Context, esquema: T): Promise<{ datos: z.output<T> } | { respuesta: Response }> {
  if (Number(c.req.header('Content-Length') ?? 0) > MAX_CUERPO) {
    return { respuesta: errorAdmin(c, 413, 'CUERPO_EXCESIVO', 'El cuerpo de la petición es demasiado grande.') };
  }
  let bruto: unknown;
  try {
    const texto = await c.req.text();
    if (texto.length > MAX_CUERPO) return { respuesta: errorAdmin(c, 413, 'CUERPO_EXCESIVO', 'El cuerpo de la petición es demasiado grande.') };
    bruto = JSON.parse(texto);
  } catch {
    return { respuesta: errorAdmin(c, 400, 'JSON_NO_VALIDO', 'El cuerpo no es JSON válido.') };
  }
  const analizado = esquema.safeParse(bruto);
  if (!analizado.success) {
    const detalles = analizado.error.issues.map((i) => ({ campo: i.path.join('.'), mensaje: i.message }));
    return { respuesta: errorAdmin(c, 422, 'DATOS_NO_VALIDOS', 'Hay campos no válidos.', detalles) };
  }
  return { datos: analizado.data };
}
