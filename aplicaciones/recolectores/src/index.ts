import { ejecutarCiclo } from './ciclo.js';
import { fetchConFixtures } from './noticias/fixtures.js';
import { probarFuente, publicar, recopilar, vistaPrevia, type EntornoNoticias, type Herramientas } from './noticias/pipeline.js';
import { tareas } from './tareas.js';

type EntornoRecolector = Env & EntornoNoticias & { SECRETO_INTERNO?: string };

/** MODO conocidos. Cualquier otro valor (errata, variable ausente) cierra el Worker. */
const MODOS = new Set(['local', 'staging', 'produccion']);
export const modoValido = (modo: unknown): boolean => typeof modo === 'string' && MODOS.has(modo);

const json = (cuerpo: unknown, estado = 200) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

async function iguales(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([a, b].map((t) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))));
  return crypto.subtle.timingSafeEqual(x as ArrayBuffer, y as ArrayBuffer);
}

/** fetch real, salvo el host de fixtures que solo existe en MODO local. */
const herramientas = (env: EntornoRecolector): Herramientas => ({
  fetch: env.MODO === 'local' ? fetchConFixtures(fetch, () => new Date()) : fetch,
});

/**
 * Rutas internas para la administración. Solo se alcanzan por el service
 * binding de la API (este Worker no tiene subdominio ni rutas públicas) y,
 * además, exigen SECRETO_INTERNO. Nada de esto atiende tráfico de consumidores.
 */
async function atenderInterno(peticion: Request, env: EntornoRecolector): Promise<Response> {
  const secreto = env.SECRETO_INTERNO;
  if (!secreto || !(await iguales(peticion.headers.get('X-Secreto-Interno') ?? '', secreto))) return json({ exito: false }, 401);
  const accion = new URL(peticion.url).pathname.replace(/^\/interno\//, '');
  const cuerpo = (await peticion.json().catch(() => ({}))) as { fuenteId?: unknown };
  const fuenteId = typeof cuerpo.fuenteId === 'string' ? cuerpo.fuenteId : undefined;
  const ahora = new Date();
  switch (accion) {
    case 'probar-fuente': {
      if (!fuenteId) return json({ exito: false, error: { codigo: 'DATOS_NO_VALIDOS', mensaje: 'Falta fuenteId.' } }, 422);
      const r = await probarFuente(env, fuenteId, ahora, herramientas(env));
      return json(r.cuerpo, r.estado);
    }
    case 'ejecutar':
      return json({ exito: true, datos: await recopilar(env, ahora, herramientas(env), { modo: 'manual', ...(fuenteId && { fuenteId }) }) });
    case 'vista-previa': {
      const r = await vistaPrevia(env, ahora);
      return json(r.cuerpo, r.estado);
    }
    case 'publicar-edicion': {
      const r = await publicar(env, ahora);
      return json(r.cuerpo, r.estado);
    }
    default:
      return json({ exito: false }, 404);
  }
}

export default {
  async fetch(peticion, env) {
    if (!modoValido(env.MODO)) return json({ exito: false, error: { codigo: 'MODO_DESCONOCIDO', mensaje: 'Configuración de MODO no válida.' } }, 503);
    const url = new URL(peticion.url);
    if (peticion.method === 'POST' && url.pathname.startsWith('/interno/')) return atenderInterno(peticion, env);
    return new Response(null, { status: 404 });
  },
  async scheduled(controlador, env) {
    if (!modoValido(env.MODO)) {
      console.error('Recolección detenida: MODO desconocido');
      return;
    }
    const ahora = new Date(controlador.scheduledTime);
    const resumen = await ejecutarCiclo(env, ahora, tareas);
    const noticias = await recopilar(env, ahora, herramientas(env), { modo: 'ciclo' }).catch((error: unknown) => ({ resultado: 'error', motivo: String(error) }));
    console.warn('Ciclo de recolección', JSON.stringify({ resumen, noticias }));
  },
} satisfies ExportedHandler<EntornoRecolector>;
