import type { MiddlewareHandler } from 'hono';
import type { Entorno } from '../tipos.js';
import { errorAdmin } from './respuestas.js';

const LIMITE_POR_MINUTO = 120;
const LONGITUD_MINIMA_SECRETO = 32;
/** Identificador del operador mientras el acceso sea por secreto compartido. */
export const ACTOR_SECRETO = 'operador-secreto';

async function resumen(texto: string): Promise<ArrayBuffer> {
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
}

/**
 * Comparación en tiempo constante: se comparan los SHA-256 (misma longitud
 * siempre) con timingSafeEqual, así ni el contenido ni la longitud del token se
 * filtran por tiempos de respuesta.
 */
export async function tokenValido(token: string, secreto: string): Promise<boolean> {
  const [a, b] = await Promise.all([resumen(token), resumen(secreto)]);
  return crypto.subtle.timingSafeEqual(a, b);
}

/**
 * Guardia de /admin/v1. Orden: CORS solo para orígenes del portal → límite por
 * minuto (cuenta también los intentos fallidos) → token Bearer. Provisional:
 * cuando exista el login de cuentas se sustituye por sesión + rol administrador
 * sin tocar las rutas (solo cambia cómo se fija `actor`).
 */
export const guardiaAdmin: MiddlewareHandler<Entorno> = async (c, next) => {
  const { deps } = c.var;
  const origen = c.req.header('Origin');
  const origenPermitido = origen !== undefined && deps.origenesAdmin.includes(origen);
  if (origen !== undefined && !origenPermitido) return errorAdmin(c, 403, 'ORIGEN_NO_AUTORIZADO', 'Origen no autorizado para la administración.');
  if (origenPermitido) {
    c.header('Access-Control-Allow-Origin', origen);
    c.header('Vary', 'Origin');
  }
  if (c.req.method === 'OPTIONS') {
    if (!origenPermitido) return c.body(null, 403);
    c.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
    c.header('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    c.header('Access-Control-Max-Age', '600');
    return c.body(null, 204);
  }

  try {
    if (!(await deps.gobernador.admitirAdmin(deps.reloj.ahora().getTime(), LIMITE_POR_MINUTO))) {
      c.header('Retry-After', '60');
      return errorAdmin(c, 429, 'LIMITE_TEMPORAL', 'Demasiadas peticiones de administración. Espera un minuto.');
    }
  } catch {
    return errorAdmin(c, 503, 'CONTROL_NO_DISPONIBLE', 'El control de acceso no está disponible.');
  }

  const secreto = deps.secretoAdmin;
  if (!secreto || secreto.length < LONGITUD_MINIMA_SECRETO) {
    return errorAdmin(c, 503, 'ADMIN_NO_CONFIGURADA', 'La administración no está configurada (falta SECRETO_ADMIN).');
  }
  const token = /^Bearer (\S{1,200})$/.exec(c.req.header('Authorization') ?? '')?.[1];
  if (!token || !(await tokenValido(token, secreto))) {
    return errorAdmin(c, 401, 'TOKEN_NO_VALIDO', 'Falta el token de administración o no es válido.');
  }
  c.set('actor', ACTOR_SECRETO);
  c.header('X-Robots-Tag', 'noindex');
  await next();
  return undefined;
};
