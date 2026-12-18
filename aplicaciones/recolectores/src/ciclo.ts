import { abrirEjecucion, cerrarEjecucion, presupuestoUsado, registrarIncidencia, ultimaCorrecta } from './ejecuciones.js';
import { huella, publicar } from './publicador.js';
import { conReintentos } from './reintentos.js';
import type { Tarea } from './tipos.js';

export interface EntornoCiclo {
  DATOS_KV: KVNamespace;
  REGISTRO_D1: D1Database;
  MODO: string;
  RECOLECCION_HABILITADA: string;
  MAXIMO_LLAMADAS_DIA: string;
  MAXIMO_ESCRITURAS_DIA: string;
}

export interface ResumenTarea {
  servicio: string;
  resultado: 'publicada' | 'sin_cambios' | 'error' | 'omitida';
  motivo?: string;
}

/** Mensaje de error apto para guardar: sin URLs, tokens ni trazas. */
function sanear(error: unknown): string {
  const texto = error instanceof Error ? `${error.name}: ${error.message}` : 'Error desconocido';
  return texto.replace(/https?:\/\/\S+/g, '[url]').slice(0, 200);
}

/**
 * Un disparo del cron: recorre las tareas, ejecuta solo las debidas y dentro del
 * presupuesto. Un fallo nunca borra lo publicado: el último válido se conserva (T07).
 */
export async function ejecutarCiclo(
  env: EntornoCiclo,
  ahora: Date,
  lista: readonly Tarea<unknown>[],
  esperar?: (ms: number) => Promise<void>,
): Promise<ResumenTarea[]> {
  if (env.RECOLECCION_HABILITADA !== 'true') return lista.map((t) => ({ servicio: t.servicio, resultado: 'omitida', motivo: 'interruptor global' }));

  const resumen: ResumenTarea[] = [];
  const usado = await presupuestoUsado(env.REGISTRO_D1, ahora.toISOString().slice(0, 10));
  for (const tarea of lista) {
    const omitir = (motivo: string) => resumen.push({ servicio: tarea.servicio, resultado: 'omitida', motivo });
    const { configuracion } = tarea;
    if (!configuracion.habilitado) { omitir('deshabilitada'); continue; }
    if (tarea.licencia === 'pendiente') { omitir('licencia pendiente'); continue; }
    if (tarea.licencia === 'fixture' && env.MODO !== 'local') { omitir('fixture fuera de local'); continue; }
    if (usado.llamadas >= Number(env.MAXIMO_LLAMADAS_DIA) || usado.escrituras + 2 > Number(env.MAXIMO_ESCRITURAS_DIA)) {
      await registrarIncidencia(env.REGISTRO_D1, tarea.servicio, 'Presupuesto diario de recolección agotado', ahora);
      omitir('presupuesto agotado');
      continue;
    }
    const ultima = await ultimaCorrecta(env.REGISTRO_D1, tarea.servicio);
    if (ultima && ahora.getTime() - ultima.getTime() < configuracion.actualizacionMinutos * 60_000) { omitir('no le toca'); continue; }

    // Bloqueo: la ejecución abierta caduca tras todos los intentos posibles.
    const caducidadMs = (configuracion.maximoReintentos + 1) * (configuracion.timeoutSegundos + 31) * 1000;
    const idEjecucion = await abrirEjecucion(env.REGISTRO_D1, tarea.servicio, ahora, caducidadMs);
    if (!idEjecucion) { omitir('ejecución solapada'); continue; }

    let llamadas = 0;
    let escrituras = 0;
    try {
      const contexto = {
        ahora,
        timeoutMs: configuracion.timeoutSegundos * 1000,
        maximoBytes: configuracion.maximoBytes,
        registrarLlamada: () => void llamadas++,
      };
      const origen = await conReintentos(() => tarea.adaptador.obtener(contexto), configuracion.maximoReintentos, esperar);
      const datos = tarea.adaptador.normalizar(origen);
      const fechaActualizacion = tarea.fechaDatos(datos);
      const base = Date.parse(fechaActualizacion);
      const instantanea = tarea.esquemaInstantanea.parse({
        version: 1,
        servicio: tarea.servicio,
        segmento: tarea.segmento,
        versionDatos: `${tarea.adaptador.identificador}-${await huella(datos)}`,
        fechaActualizacion,
        fechaCaducidad: new Date(base + configuracion.vigenciaSegundos * 1000).toISOString(),
        fechaLimite: new Date(base + configuracion.antiguedadMaximaSegundos * 1000).toISOString(),
        esFixture: tarea.licencia === 'fixture',
        fuentes: tarea.fuentes,
        datos,
      }) as { versionDatos: string };
      const publicacion = await publicar(env.DATOS_KV, tarea.servicio, tarea.segmento, instantanea);
      escrituras = publicacion.escrituras;
      const resultado = publicacion.publicada ? 'publicada' : 'sin_cambios';
      await cerrarEjecucion(env.REGISTRO_D1, idEjecucion, { fin: new Date(), resultado, llamadas, escrituras });
      resumen.push({ servicio: tarea.servicio, resultado });
    } catch (error) {
      const motivo = sanear(error);
      await cerrarEjecucion(env.REGISTRO_D1, idEjecucion, { fin: new Date(), resultado: 'error', llamadas, escrituras, error: motivo });
      await registrarIncidencia(env.REGISTRO_D1, tarea.servicio, `Recolección fallida, se conserva el último válido. ${motivo}`, ahora);
      resumen.push({ servicio: tarea.servicio, resultado: 'error', motivo });
    }
    usado.llamadas += llamadas;
    usado.escrituras += escrituras;
  }
  return resumen;
}
