import type { MiddlewareHandler } from 'hono';
import type { Entorno } from '../tipos.js';
import { errorAdmin } from './respuestas.js';

const LIMITE_POR_MINUTO = 120;
const FALLOS_POR_MINUTO_Y_ORIGEN = 10;
const LONGITUD_MINIMA_SECRETO = 40;

/** Rechaza secretos ausentes, cortos o el marcador de .dev.vars.ejemplo. */
export function secretoAdminUtilizable(secreto: string | undefined): secreto is string {
  return secreto !== undefined && secreto.length >= LONGITUD_MINIMA_SECRETO && !secreto.toLowerCase().startsWith('cambia-esto');
}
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
 * Guardia de /admin/v1. Orden: CORS solo para orígenes del portal → secreto
 * configurado → token Bearer (los fallos cuentan por IP en el DO «admin») →
 * límite global por minuto de peticiones autenticadas. Nada de esto toca la
 * instancia del DO de cuotas públicas. Provisional:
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

  const secreto = deps.secretoAdmin;
  if (!secretoAdminUtilizable(secreto)) {
    return errorAdmin(c, 503, 'ADMIN_NO_CONFIGURADA', 'La administración no está configurada (SECRETO_ADMIN ausente, corto o de ejemplo).');
  }
  const limiteSuperado = () => {
    c.header('Retry-After', '60');
    return errorAdmin(c, 429, 'LIMITE_TEMPORAL', 'Demasiadas peticiones de administración. Espera un minuto.');
  };
  const ahoraMs = deps.reloj.ahora().getTime();
  try {
    const token = /^Bearer (\S{1,200})$/.exec(c.req.header('Authorization') ?? '')?.[1];
    if (!token || !(await tokenValido(token, secreto))) {
      const origenIp = c.req.header('CF-Connecting-IP') ?? 'desconocido';
      if (!(await deps.limitadorAdmin.registrarFalloAdmin(origenIp, ahoraMs, FALLOS_POR_MINUTO_Y_ORIGEN))) return limiteSuperado();
      return errorAdmin(c, 401, 'TOKEN_NO_VALIDO', 'Falta el token de administración o no es válido.');
    }
    if (!(await deps.limitadorAdmin.admitirAdmin(ahoraMs, LIMITE_POR_MINUTO))) return limiteSuperado();
  } catch {
    return errorAdmin(c, 503, 'CONTROL_NO_DISPONIBLE', 'El control de acceso no está disponible.');
  }
  c.set('actor', ACTOR_SECRETO);
  c.header('X-Robots-Tag', 'noindex');
  await next();
  return undefined;
};
