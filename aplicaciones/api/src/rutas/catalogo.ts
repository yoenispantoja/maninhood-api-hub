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

/**
 * «datos-de-prueba» solo puede existir en MODO local, donde los colectores usan fixtures. Fuera de local un
 * servicio publicado nunca se anuncia con datos de prueba, aunque el manifiesto guardado en KV sea anterior a
 * que su ficha dejara de serlo (el manifiesto se regenera al editar una ficha, no al migrar D1).
 */
export function sanearEstados(manifiesto: ManifiestoCatalogo, modo: string): ManifiestoCatalogo {
  if (modo === 'local') return manifiesto;
  return { ...manifiesto, servicios: manifiesto.servicios.map((s) => (s.estado === 'datos-de-prueba' ? { ...s, estado: 'disponible' as const } : s)) };
}

async function leerManifiesto(leer: (clave: string) => Promise<unknown>, modo: string): Promise<ManifiestoCatalogo | null> {
  const analizado = esquemaManifiestoCatalogo.safeParse(await leer(CLAVE_MANIFIESTO));
  return analizado.success ? sanearEstados(analizado.data, modo) : null;
}

rutaCatalogo.get('/catalogo', async (c) => {
  const manifiesto = await leerManifiesto(c.var.deps.instantaneas.leer, c.env.MODO).catch(() => null);
  if (!manifiesto) return responderError(c, 503, 'DATOS_NO_DISPONIBLES', 'El catálogo no está disponible.');
  c.header('Cache-Control', 'public, max-age=60');
  return c.json({ exito: true, datos: manifiesto.servicios, metadatos: { generadoEn: manifiesto.generadoEn } });
});

rutaCatalogo.get('/openapi.json', async (c) => {
  // `servers` es el origen desde el que se pidió el documento: así nunca anuncia otro entorno.
  // Tras el portal (hub.manin-hood.com/api) la función de Pages avisa del prefijo; solo se admite «/api».
  const origen = new URL(c.req.url).origin + (c.req.header('X-Prefijo-Publico') === '/api' ? '/api' : '');
  const manifiesto = await leerManifiesto(c.var.deps.instantaneas.leer, c.env.MODO).catch(() => null);
  if (!manifiesto) return c.json({ ...openapiInicial, servers: [{ url: origen, description: 'API de ManinHood API Hub.' }] });
  if (memoria?.generadoEn !== manifiesto.generadoEn || memoria.origen !== origen) {
    memoria = { generadoEn: manifiesto.generadoEn, origen, documento: generarOpenApi(manifiesto.servicios, origen) };
  }
  c.header('Cache-Control', 'public, max-age=60');
  return c.json(memoria.documento as Record<string, unknown>);
});
