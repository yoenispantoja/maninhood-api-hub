import { Hono } from 'hono';
import { CLAVE_MANIFIESTO, esquemaManifiestoCatalogo, generarOpenApi, type ManifiestoCatalogo } from '@maninhood/contratos';
// Documento de una base recién migrada; se sirve si aún no hay manifiesto en KV.
import openapiInicial from '../../../../documentacion/openapi.json';
import { responderError } from '../errores.js';
import type { Entorno } from '../tipos.js';

/**
 * Rutas públicas que describen el catálogo. No requieren clave ni entregan datos
 * protegidos: leen solo el manifiesto de KV (nunca D1). El OpenAPI se genera con
 * los servicios publicados y se memoriza por versión del manifiesto.
 */
export const rutaCatalogo = new Hono<Entorno>();

let memoria: { generadoEn: string; origen: string; documento: unknown } | null = null;

async function leerManifiesto(leer: (clave: string) => Promise<unknown>): Promise<ManifiestoCatalogo | null> {
  const analizado = esquemaManifiestoCatalogo.safeParse(await leer(CLAVE_MANIFIESTO));
  return analizado.success ? analizado.data : null;
}

rutaCatalogo.get('/catalogo', async (c) => {
  const manifiesto = await leerManifiesto(c.var.deps.instantaneas.leer).catch(() => null);
  if (!manifiesto) return responderError(c, 503, 'DATOS_NO_DISPONIBLES', 'El catálogo no está disponible.');
  c.header('Cache-Control', 'public, max-age=60');
  return c.json({ exito: true, datos: manifiesto.servicios, metadatos: { generadoEn: manifiesto.generadoEn } });
});

rutaCatalogo.get('/openapi.json', async (c) => {
  // `servers` es el origen desde el que se pidió el documento: así nunca anuncia otro entorno.
  const origen = new URL(c.req.url).origin;
  const manifiesto = await leerManifiesto(c.var.deps.instantaneas.leer).catch(() => null);
  if (!manifiesto) return c.json({ ...openapiInicial, servers: [{ url: origen, description: 'API de ManinHood API Hub.' }] });
  if (memoria?.generadoEn !== manifiesto.generadoEn || memoria.origen !== origen) {
    memoria = { generadoEn: manifiesto.generadoEn, origen, documento: generarOpenApi(manifiesto.servicios, origen) };
  }
  c.header('Cache-Control', 'public, max-age=60');
  return c.json(memoria.documento as Record<string, unknown>);
});
