import { ejecutarCiclo } from './ciclo.js';
import { ejecutarColector, ejecutarColectores } from './colectores/ejecutor.js';
import { colectorDe, colectores, colectorMarcadores } from './colectores/registro.js';
import { obtenerFuenteServicio } from './colectores/repositorio.js';
import { fetchConFixtures } from './noticias/fixtures.js';
import { probarFuente, publicar, recopilar, vistaPrevia, type EntornoNoticias, type Herramientas } from './noticias/pipeline.js';
import { tareas } from './tareas.js';

type EntornoRecolector = Env & EntornoNoticias & { SECRETO_INTERNO?: string; MAXIMO_COLECTORES_POR_CICLO?: string };

/** (No exportar: workerd trata cada export del módulo principal como entrypoint.) Segundo cron: colectores de servicios (tiempo, tasas…), separado del de noticias para repartir la CPU. */
const CRON_COLECTORES = '2,32 * * * *';

/** Tercer cron: solo marcadores (cada 15 min). Decide por sí mismo qué ligas tocan y respeta su presupuesto propio. */
const CRON_MARCADORES = '7,22,37,52 * * * *';

/** MODO conocidos. Cualquier otro valor (errata, variable ausente) cierra el Worker. */
const MODOS = new Set(['local', 'staging', 'produccion']);
const modoValido = (modo: unknown): boolean => typeof modo === 'string' && MODOS.has(modo);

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
  const cuerpo = (await peticion.json().catch(() => ({}))) as { fuenteId?: unknown; servicio?: unknown };
  const fuenteId = typeof cuerpo.fuenteId === 'string' ? cuerpo.fuenteId : undefined;
  const servicio = typeof cuerpo.servicio === 'string' ? cuerpo.servicio : undefined;
  const ahora = new Date();
  switch (accion) {
    case 'probar-fuente': {
      if (!fuenteId) return json({ exito: false, error: { codigo: 'DATOS_NO_VALIDOS', mensaje: 'Falta fuenteId.' } }, 422);
      const r = await probarFuente(env, fuenteId, ahora, herramientas(env));
      return json(r.cuerpo, r.estado);
    }
    case 'ejecutar':
      return json({ exito: true, datos: await recopilar(env, ahora, herramientas(env), { modo: 'manual', ...(fuenteId && { fuenteId }) }) });
    case 'probar-fuente-servicio': {
      // Prueba en seco de TODO el servicio de la fuente: sin ella un colector con varias fuentes no se puede verificar.
      const fuente = fuenteId ? await obtenerFuenteServicio(env.REGISTRO_D1, fuenteId) : null;
      const colector = fuente ? colectorDe(fuente.servicioId) : undefined;
      if (!fuente || !colector) return json({ exito: false, error: { codigo: 'NO_ENCONTRADO', mensaje: 'No existe esa fuente o su servicio no tiene colector.' } }, 404);
      return json({ exito: true, datos: { fuente: { id: fuente.id, nombre: fuente.nombre, estado: fuente.estado }, ...(await ejecutarColector(env, colector, ahora, herramientas(env), { modo: 'prueba', fuenteId: fuente.id })) } });
    }
    case 'recopilar-servicio': {
      const colector = servicio ? colectorDe(servicio) : undefined;
      if (!colector) return json({ exito: false, error: { codigo: 'NO_ENCONTRADO', mensaje: 'Ese servicio no tiene colector.' } }, 404);
      return json({ exito: true, datos: await ejecutarColector(env, colector, ahora, herramientas(env), { modo: 'manual' }) });
    }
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
    if (controlador.cron === CRON_MARCADORES) {
      const hecho = await ejecutarColector(env, colectorMarcadores, ahora, herramientas(env), { modo: 'ciclo' }).catch((error: unknown) => ({ resultado: 'error', motivo: String(error) }));
      console.warn('Ciclo de marcadores', JSON.stringify({ ...hecho, avisos: undefined, muestra: undefined }));
      return;
    }
    if (controlador.cron === CRON_COLECTORES) {
      const hechos = await ejecutarColectores(env, colectores.filter((c) => !c.cronPropio), ahora, herramientas(env), Number(env.MAXIMO_COLECTORES_POR_CICLO ?? '1')).catch((error: unknown) => [{ resultado: 'error', motivo: String(error) }]);
      console.warn('Ciclo de colectores', JSON.stringify(hechos.map((h) => ({ ...h, avisos: undefined, muestra: undefined }))));
      return;
    }
    const resumen = await ejecutarCiclo(env, ahora, tareas);
    const noticias = await recopilar(env, ahora, herramientas(env), { modo: 'ciclo' }).catch((error: unknown) => ({ resultado: 'error', motivo: String(error) }));
    console.warn('Ciclo de recolección', JSON.stringify({ resumen, noticias }));
  },
} satisfies ExportedHandler<EntornoRecolector>;
