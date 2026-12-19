import { motivoUrlNoPermitida } from '@maninhood/contratos';
import { abrirEjecucion, cerrarEjecucion, presupuestoUsado, registrarIncidencia } from '../ejecuciones.js';
import { ErrorRed, obtenerTextoSeguro } from '../red.js';
import { conReintentos } from '../reintentos.js';
import { VENTANA_EDICION_HORAS, construirEdicion, publicarEdicion, type Edicion } from './edicion.js';
import { analizarFeed } from './feed.js';
import { HOST_FIXTURES } from './fixtures.js';
import { normalizarElementos, type NoticiaRecopilada, type Rechazo } from './normalizar.js';
import { crearClasificador, type Clasificador } from './reglas.js';
import {
  frescuraNoticias,
  fuentesAprobadas,
  listarReglas,
  noticiasRecientes,
  obtenerFuente,
  sentenciaActualizarFuente,
  sentenciaGuardarNoticias,
  sentenciaPurgar,
  sentenciaRegistrarLectura,
  type FuenteConEstado,
} from './repositorio.js';
import { robotsPermite } from './robots.js';

/**
 * Pipeline de noticias: RECOPILAR (leer feeds aprobados respetando robots.txt,
 * lectura condicional y presupuesto) → CONSTRUIR (normalizar, deduplicar,
 * clasificar) → DISPONER (edición en KV). Solo usa URLs del registro de fuentes,
 * nunca parámetros de consumidores, y cada lectura queda registrada.
 */

export interface EntornoNoticias {
  DATOS_KV: KVNamespace;
  REGISTRO_D1: D1Database;
  MODO: string;
  RECOLECCION_HABILITADA: string;
  MAXIMO_LLAMADAS_DIA: string;
  MAXIMO_ESCRITURAS_DIA: string;
  MAXIMO_FUENTES_POR_CICLO: string;
}

export interface Herramientas {
  fetch: typeof fetch;
  esperar?: (ms: number) => Promise<void>;
}

const SERVICIO = 'noticias';
const TIPOS_FEED = ['application/rss+xml', 'application/atom+xml', 'application/rdf+xml', 'application/xml', 'text/xml', 'application/feed+json', 'application/json'];
// 1 MiB: los feeds reales de titulares rara vez pasan de 300 KB y el plan Free da 10 ms de CPU.
const MAXIMO_BYTES_FEED = 1_048_576;
const VIGENCIA_ROBOTS_MS = 24 * 3_600_000;
const TIMEOUT_MS = 10_000;

/** Mensaje apto para guardar: sin URLs ni trazas. */
const sanear = (error: unknown) => (error instanceof Error ? `${error.name}: ${error.message}` : 'Error desconocido').replace(/https?:\/\/\S+/g, '[url]').slice(0, 200);

export interface ResultadoLectura {
  resultado: 'correcta' | 'sin_cambios' | 'error' | 'bloqueada_robots';
  robots: FuenteConEstado['robots'];
  robotsComprobadoEn: string | null;
  etag: string | null;
  ultimaModificacion: string | null;
  llamadas: number;
  leidos: number;
  formato: string | null;
  aceptados: NoticiaRecopilada[];
  rechazados: Rechazo[];
  error?: string;
}

/** Lee una fuente. En modo prueba no usa lectura condicional y siempre revisa robots.txt. */
export async function leerFuente(
  fuente: FuenteConEstado,
  ahora: Date,
  herramientas: Herramientas,
  opciones: { prueba: boolean; clasificador: Clasificador; modo: string },
): Promise<ResultadoLectura> {
  const base: ResultadoLectura = {
    resultado: 'error',
    robots: fuente.robots,
    robotsComprobadoEn: fuente.robotsComprobadoEn,
    etag: fuente.etag,
    ultimaModificacion: fuente.ultimaModificacion,
    llamadas: 0,
    leidos: 0,
    formato: null,
    aceptados: [],
    rechazados: [],
  };
  const url = new URL(fuente.urlFeed);
  const motivoUrl = motivoUrlNoPermitida(fuente.urlFeed);
  if (motivoUrl) return { ...base, error: motivoUrl };
  if ((fuente.esEjemplo || url.hostname === HOST_FIXTURES) && opciones.modo !== 'local') {
    return { ...base, error: 'Las fuentes de ejemplo solo funcionan en local.' };
  }
  const lectura = { hostsPermitidos: [url.hostname], timeoutMs: TIMEOUT_MS, fetch: herramientas.fetch };

  try {
    // 1. robots.txt: ausente (404) = permitido; ilegible = no se lee el feed.
    const robotsCaducado = !fuente.robotsComprobadoEn || ahora.getTime() - Date.parse(fuente.robotsComprobadoEn) > VIGENCIA_ROBOTS_MS;
    if (opciones.prueba || robotsCaducado || fuente.robots === 'sin_comprobar' || fuente.robots === 'error') {
      base.llamadas++;
      try {
        const robots = await obtenerTextoSeguro(`https://${url.hostname}/robots.txt`, {
          ...lectura,
          maximoBytes: 262_144,
          tiposContenido: ['text/plain', ''],
          admitir404: true,
        });
        base.robots = robots.estado === 404 || robotsPermite(robots.texto, url.pathname + url.search) ? 'permitido' : 'bloqueado';
      } catch (error) {
        base.robots = 'error';
        base.robotsComprobadoEn = ahora.toISOString();
        return { ...base, error: `robots.txt no disponible (${sanear(error)}); no se lee el feed` };
      }
      base.robotsComprobadoEn = ahora.toISOString();
    }
    if (base.robots === 'bloqueado') return { ...base, resultado: 'bloqueada_robots', error: 'robots.txt no permite leer este feed' };

    // 2. Feed con lectura condicional y reintentos acotados.
    const respuesta = await conReintentos(
      () => {
        base.llamadas++;
        return obtenerTextoSeguro(fuente.urlFeed, {
          ...lectura,
          maximoBytes: MAXIMO_BYTES_FEED,
          tiposContenido: TIPOS_FEED,
          cabeceras: { Accept: TIPOS_FEED.join(', ') },
          ...(!opciones.prueba && { condicional: { etag: fuente.etag, ultimaModificacion: fuente.ultimaModificacion } }),
        });
      },
      2,
      herramientas.esperar,
    );
    if (respuesta.estado === 304) return { ...base, resultado: 'sin_cambios' };
    base.etag = respuesta.etag;
    base.ultimaModificacion = respuesta.ultimaModificacion;

    // 3. Analizar y normalizar.
    const feed = analizarFeed(respuesta.texto, fuente.formato);
    const { aceptados, rechazados } = await normalizarElementos(feed.elementos, fuente, ahora, opciones.clasificador.excluida, feed.idioma);
    return { ...base, resultado: 'correcta', formato: feed.formato, leidos: feed.elementos.length, aceptados, rechazados };
  } catch (error) {
    return { ...base, error: sanear(error) };
  }
}

/** «Probar fuente»: lectura en seco. No guarda noticias ni publica; sí registra la prueba. */
export async function probarFuente(env: EntornoNoticias, fuenteId: string, ahora: Date, herramientas: Herramientas) {
  const fuente = await obtenerFuente(env.REGISTRO_D1, fuenteId);
  if (!fuente) return { estado: 404, cuerpo: { exito: false, error: { codigo: 'NO_ENCONTRADO', mensaje: 'No existe esa fuente.' } } };
  if (env.RECOLECCION_HABILITADA !== 'true') {
    return { estado: 409, cuerpo: { exito: false, error: { codigo: 'RECOLECCION_APAGADA', mensaje: 'El interruptor global de recolección está apagado.' } } };
  }
  const clasificador = crearClasificador(await listarReglas(env.REGISTRO_D1));
  const r = await leerFuente(fuente, ahora, herramientas, { prueba: true, clasificador, modo: env.MODO });
  await env.REGISTRO_D1.batch([
    sentenciaRegistrarLectura(env.REGISTRO_D1, {
      fuenteId,
      modo: 'prueba',
      inicio: ahora,
      fin: new Date(),
      resultado: r.resultado,
      leidos: r.leidos,
      aceptados: r.aceptados.length,
      rechazados: r.rechazados.length,
      llamadas: r.llamadas,
      ...(r.error && { error: r.error }),
    }),
    // El resultado de robots sí se guarda: es información sobre la fuente, no datos.
    env.REGISTRO_D1.prepare('UPDATE fuentes_noticias SET robots = ?, robots_comprobado_en = ? WHERE id = ?').bind(r.robots, r.robotsComprobadoEn, fuenteId),
  ]);
  return {
    estado: 200,
    cuerpo: {
      exito: true,
      datos: {
        fuente: { id: fuente.id, nombre: fuente.nombre, estado: fuente.estado },
        resultado: r.resultado,
        robots: r.robots,
        formato: r.formato,
        leidos: r.leidos,
        llamadas: r.llamadas,
        error: r.error ?? null,
        aceptados: r.aceptados.map((n) => ({ ...n, ...clasificador.clasificar(n, fuente) })),
        rechazados: r.rechazados,
      },
    },
  };
}

async function construirDesdeD1(env: EntornoNoticias, ahora: Date): Promise<Edicion | null> {
  const fuentes = await fuentesAprobadas(env.REGISTRO_D1, env.MODO);
  if (fuentes.length === 0) return null;
  const [reglas, frescura, filas] = await Promise.all([
    listarReglas(env.REGISTRO_D1),
    frescuraNoticias(env.REGISTRO_D1),
    noticiasRecientes(env.REGISTRO_D1, new Date(ahora.getTime() - VENTANA_EDICION_HORAS * 3_600_000), fuentes.map((f) => f.id)),
  ]);
  return construirEdicion(filas, new Map(fuentes.map((f) => [f.id, f])), crearClasificador(reglas), ahora, frescura);
}

const sinFuentes = { estado: 409, cuerpo: { exito: false, error: { codigo: 'SIN_FUENTES_APROBADAS', mensaje: 'No hay fuentes aprobadas: nada que publicar.' } } };

/** Resumen de la edición que se publicaría ahora, sin escribir en KV. */
export async function vistaPrevia(env: EntornoNoticias, ahora: Date) {
  const edicion = await construirDesdeD1(env, ahora);
  if (!edicion) return sinFuentes;
  const portada = edicion.segmentos.get('portada');
  return {
    estado: 200,
    cuerpo: {
      exito: true,
      datos: {
        totales: edicion.totales,
        esFixture: portada?.esFixture ?? false,
        segmentos: [...edicion.segmentos].map(([segmento, s]) => ({ segmento, noticias: s.datos.length, versionDatos: s.versionDatos })),
        portada: (portada?.datos ?? []).slice(0, 20),
      },
    },
  };
}

async function escriturasDisponibles(env: EntornoNoticias, ahora: Date) {
  const usado = await presupuestoUsado(env.REGISTRO_D1, ahora.toISOString().slice(0, 10));
  return { usado, llamadas: Number(env.MAXIMO_LLAMADAS_DIA) - usado.llamadas, escrituras: Number(env.MAXIMO_ESCRITURAS_DIA) - usado.escrituras };
}

/** Publica la edición desde lo ya recopilado (sin leer fuentes). */
export async function publicar(env: EntornoNoticias, ahora: Date) {
  const edicion = await construirDesdeD1(env, ahora);
  if (!edicion) return sinFuentes;
  const disponibles = await escriturasDisponibles(env, ahora);
  const id = await abrirEjecucion(env.REGISTRO_D1, SERVICIO, ahora, 120_000);
  if (!id) return { estado: 409, cuerpo: { exito: false, error: { codigo: 'EJECUCION_SOLAPADA', mensaje: 'Ya hay una ejecución de noticias en curso.' } } };
  const { escrituras, omitidos } = await publicarEdicion(env.DATOS_KV, edicion, ahora, Math.max(0, disponibles.escrituras));
  await cerrarEjecucion(env.REGISTRO_D1, id, { fin: new Date(), resultado: escrituras > 0 ? 'publicada' : 'sin_cambios', llamadas: 0, escrituras });
  return { estado: 200, cuerpo: { exito: true, datos: { totales: edicion.totales, escrituras, omitidosPorPresupuesto: omitidos } } };
}

/** Lee una fuente, guarda lo aceptado y registra la lectura. Devuelve cuántas noticias eran nuevas. */
async function procesarFuente(
  db: D1Database,
  fuente: FuenteConEstado,
  ahora: Date,
  herramientas: Herramientas,
  clasificador: Clasificador,
  modo: 'ciclo' | 'manual',
  entorno: string,
  resumen: ResumenRecopilacion,
): Promise<number> {
  const inicio = new Date();
  // Se marca la lectura ANTES de leer: si esta fuente agota la CPU y la invocación
  // muere, el siguiente disparo no vuelve a empezar por ella (no bloquea al resto).
  await db.prepare('UPDATE fuentes_noticias SET ultima_lectura_en = ? WHERE id = ?').bind(ahora.toISOString(), fuente.id).run();
  const r = await leerFuente(fuente, ahora, herramientas, { prueba: false, clasificador, modo: entorno });
  resumen.llamadas += r.llamadas;
  const sentencias = [
    sentenciaActualizarFuente(db, fuente.id, {
      robots: r.robots,
      robotsComprobadoEn: r.robotsComprobadoEn,
      etag: r.etag,
      ultimaModificacion: r.ultimaModificacion,
      ultimaLecturaEn: ahora.toISOString(),
    }),
    sentenciaRegistrarLectura(db, {
      fuenteId: fuente.id,
      modo,
      inicio,
      fin: new Date(),
      resultado: r.resultado,
      leidos: r.leidos,
      aceptados: r.aceptados.length,
      rechazados: r.rechazados.length,
      llamadas: r.llamadas,
      ...(r.error && { error: r.error }),
    }),
  ];
  if (r.aceptados.length > 0) sentencias.unshift(sentenciaGuardarNoticias(db, r.aceptados, ahora));
  const [insercion] = await db.batch(sentencias);
  if (r.resultado === 'error') await registrarIncidencia(db, SERVICIO, `Fuente ${fuente.id}: ${r.error ?? 'error'}`, ahora);
  resumen.fuentes.push({ id: fuente.id, resultado: r.resultado, aceptados: r.aceptados.length, rechazados: r.rechazados.length, ...(r.error && { error: r.error }) });
  return r.aceptados.length > 0 ? (insercion?.meta.changes ?? 0) : 0;
}

export interface ResumenRecopilacion {
  resultado: 'completada' | 'omitida';
  motivo?: string;
  fuentes: { id: string; resultado: string; aceptados: number; rechazados: number; error?: string }[];
  llamadas: number;
  escrituras: number;
}

/**
 * Un pase de recopilación: fuentes aprobadas a las que les toca (o una
 * concreta en modo manual), dentro del presupuesto diario y con bloqueo contra
 * solapes. Si entraron noticias nuevas, se reconstruye y publica la edición.
 */
export async function recopilar(
  env: EntornoNoticias,
  ahora: Date,
  herramientas: Herramientas,
  opciones: { modo: 'ciclo' | 'manual'; fuenteId?: string },
): Promise<ResumenRecopilacion> {
  const omitida = (motivo: string): ResumenRecopilacion => ({ resultado: 'omitida', motivo, fuentes: [], llamadas: 0, escrituras: 0 });
  if (env.RECOLECCION_HABILITADA !== 'true') return omitida('interruptor global apagado');
  const db = env.REGISTRO_D1;
  const disponibles = await escriturasDisponibles(env, ahora);
  if (disponibles.llamadas <= 0) {
    await registrarIncidencia(db, SERVICIO, 'Presupuesto diario de llamadas agotado (noticias)', ahora);
    return omitida('presupuesto de llamadas agotado');
  }

  const aprobadas = await fuentesAprobadas(db, env.MODO);
  const candidatas = opciones.fuenteId
    ? aprobadas.filter((f) => f.id === opciones.fuenteId)
    : aprobadas
        .filter((f) => !f.ultimaLecturaEn || ahora.getTime() - Date.parse(f.ultimaLecturaEn) >= f.frecuenciaMinutos * 60_000)
        // Primero las que llevan más tiempo sin leerse (o nunca leídas).
        .sort((a, b) => (a.ultimaLecturaEn ?? '').localeCompare(b.ultimaLecturaEn ?? ''));
  if (opciones.fuenteId && candidatas.length === 0) return omitida('la fuente no existe o no está aprobada');
  const lote = candidatas.slice(0, Number(env.MAXIMO_FUENTES_POR_CICLO));
  if (lote.length === 0) return omitida('ninguna fuente aprobada le toca');

  const id = await abrirEjecucion(db, SERVICIO, ahora, lote.length * 3 * (TIMEOUT_MS + 31_000));
  if (!id) return omitida('ejecución solapada');

  const resumen: ResumenRecopilacion = { resultado: 'completada', fuentes: [], llamadas: 0, escrituras: 0 };
  let nuevas = 0;
  try {
    const clasificador = crearClasificador(await listarReglas(db));
    for (const fuente of lote) {
      if (resumen.llamadas >= disponibles.llamadas) break;
      // Cada fuente se aísla: un fallo (de red, de análisis o de D1) se registra y
      // el resto del lote sigue; la edición anterior se conserva.
      try {
        nuevas += await procesarFuente(db, fuente, ahora, herramientas, clasificador, opciones.modo, env.MODO, resumen);
      } catch (error) {
        const motivo = sanear(error);
        resumen.fuentes.push({ id: fuente.id, resultado: 'error', aceptados: 0, rechazados: 0, error: motivo });
        await registrarIncidencia(db, SERVICIO, `Fuente ${fuente.id}: ${motivo}`, ahora).catch(() => undefined);
      }
    }

    // DISPONER: solo si hay novedades (o a petición del operador).
    if (nuevas > 0 || opciones.modo === 'manual') {
      const edicion = await construirDesdeD1(env, ahora);
      if (edicion) resumen.escrituras = (await publicarEdicion(env.DATOS_KV, edicion, ahora, Math.max(0, disponibles.escrituras))).escrituras;
    }
    await sentenciaPurgar(db, ahora).run();
    await cerrarEjecucion(db, id, { fin: new Date(), resultado: resumen.escrituras > 0 ? 'publicada' : 'sin_cambios', llamadas: resumen.llamadas, escrituras: resumen.escrituras });
  } catch (error) {
    const motivo = sanear(error);
    await cerrarEjecucion(db, id, { fin: new Date(), resultado: 'error', llamadas: resumen.llamadas, escrituras: resumen.escrituras, error: motivo });
    await registrarIncidencia(db, SERVICIO, `Recopilación de noticias fallida; se conserva la última edición. ${motivo}`, ahora);
    throw error instanceof ErrorRed ? new Error(motivo) : error;
  }
  return resumen;
}
