import { Hono } from 'hono';
import type { RespuestaEstado } from '@maninhood/contratos';
import type { Entorno } from '../tipos.js';

/**
 * Comprobación de vida. Pública y sin acceso a KV/D1/DO: no revela datos ni
 * consume cuota, así que no pasa por la cadena de autorización.
 */
export const rutaEstado = new Hono<Entorno>().get('/', (c) => {
  const cuerpo: RespuestaEstado = {
    exito: true,
    datos: {
      servicio: 'maninhood-api-hub',
      entorno: c.env.MODO,
      version: c.env.VERSION_API,
      fecha: new Date().toISOString(),
    },
  };
  c.header('Cache-Control', 'no-store');
  return c.json(cuerpo);
});
