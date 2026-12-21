import { motivoUrlNoPermitida } from '@maninhood/contratos';
import { abrirEjecucion, cerrarEjecucion, presupuestoServicioUsado, presupuestoUsado, registrarIncidencia, ultimaCorrecta } from '../ejecuciones.js';
import { HOST_FIXTURES } from '../noticias/fixtures.js';
import { robotsPermite } from '../noticias/robots.js';
import { sentenciaRegistrarLectura } from '../noticias/repositorio.js';
import { ErrorRed, obtenerTextoSeguro } from '../red.js';
import { huella, publicar } from '../publicador.js';
import { conReintentos } from '../reintentos.js';
import { fuentesDeServicio, fuentesUsables, sentenciaGuardarEstadoFuente } from './repositorio.js';
import type { Colector, ContextoColector, FuenteColector, LecturaColector, ModoColector, OpcionesLecturaColector } from './tipos.js';

export interface EntornoColectores {
  DATOS_KV: KVNamespace;
  REGISTRO_D1: D1Database;
  MODO: string;
  RECOLECCION_HABILITADA: string;
  MAXIMO_LLAMADAS_DIA: string;
  MAXIMO_ESCRITURAS_DIA: string;
  /** Secretos de fuentes con clave (CLAVE_*); solo los lee el colector que los necesita. */
  CLAVE_BALLDONTLIE?: string;
}

export interface HerramientasColector {
  fetch: typeof fetch;
  esperar?: (ms: number) => Promise<void>;
}

export interface ResumenColector {
  servicio: string;
  resultado: 'publicada' | 'sin_cambios' | 'error' | 'omitida';
  motivo?: string;
  llamadas: number;
  escrituras: number;
  instantaneas: { segmento: string; versionDatos: string; cambiaria: boolean; esFixture: boolean; fechaActualizacion: string; bytes: number }[];
  avisos: string[];
  fuentes: { id: string; resultado: 'correcta' | 'sin_cambios' | 'error' | 'bloqueada_robots'; llamadas: number; robots: string; error?: string }[];
  /** Solo en pruebas: lo que se publicaría (recortado), para revisarlo en la administración. */
  muestra?: unknown;
}

const VIGENCIA_ROBOTS_MS = 24 * 3_600_000;
const TIMEOUT_MS = 10_000;
const MAX_MUESTRA_BYTES = 6000;

class ErrorRobots extends Error {
  override name = 'ErrorRobots';
}

/** Mensaje apto para guardar: sin URLs ni trazas. */
const sanear = (error: unknown) => (error instanceof Error ? `${error.name}: ${error.message}` : 'Error desconocido').replace(/https?:\/\/\S+/g, '[url]').slice(0, 240);

/** Elige el valor más tardío entre el Expires del proveedor y el mínimo propio. */
function calcularExpira(proveedor: string | null, ahora: Date, minimoMinutos: number): string {
  const propio = ahora.getTime() + minimoMinutos * 60_000;
  const dado = proveedor ? Date.parse(proveedor) : Number.NaN;
  return new Date(Number.isFinite(dado) ? Math.max(dado, propio) : propio).toISOString();
}

/** Presupuesto propio del colector (valores por defecto del colector, sobrescritos por el entorno). */
function presupuestoPropio(env: EntornoColectores, colector: Colector): { llamadas: number; escrituras: number } | null {
  if (!colector.presupuestoDia) return null;
  const variables = env as unknown as Record<string, string | undefined>;
  const nombre = colector.servicio.toUpperCase().replaceAll('-', '_');
  const valor = (sufijo: string, porDefecto: number) => {
    const numero = Number(variables[`MAXIMO_${sufijo}_${nombre}_DIA`]);
    return Number.isInteger(numero) && numero >= 0 && variables[`MAXIMO_${sufijo}_${nombre}_DIA`] !== undefined ? numero : porDefecto;
  };
  return { llamadas: valor('LLAMADAS', colector.presupuestoDia.llamadas), escrituras: valor('ESCRITURAS', colector.presupuestoDia.escrituras) };
}

interface Uso {
  llamadas: number;
  nuevas: number;
  sinCambios: number;
  error?: string;
  bloqueada?: boolean;
}

/**
 * Ejecuta un colector: lee las fuentes aprobadas con las protecciones comunes,
 * valida cada instantánea con el esquema del contrato y la publica solo si
 * cambió. Un fallo nunca borra lo publicado: el último valor bueno se conserva
 * y la API lo marca como desactualizado o no disponible según su antigüedad.
 *
 * Modos: «ciclo» (cron: respeta el intervalo y el presupuesto), «manual»
 * (operador: ignora el intervalo) y «prueba» (en seco: lee todas las fuentes del
 * servicio, aprobadas o no, no escribe KV ni el estado condicional).
 */
export async function ejecutarColector(
  env: EntornoColectores,
  colector: Colector,
  ahora: Date,
  herramientas: HerramientasColector,
  opciones: { modo: ModoColector; ultima?: Date | null; fuenteId?: string },
): Promise<ResumenColector> {
  const { modo } = opciones;
  const resumen: ResumenColector = { servicio: colector.servicio, resultado: 'omitida', llamadas: 0, escrituras: 0, instantaneas: [], avisos: [], fuentes: [] };
  const omitir = (motivo: string): ResumenColector => ({ ...resumen, motivo });
  if (env.RECOLECCION_HABILITADA !== 'true') return omitir('interruptor global apagado');
  const db = env.REGISTRO_D1;

  const todas = await fuentesDeServicio(db, colector.servicio);
  const lectura = todas.filter((f) => f.formato !== 'enlace');
  // En pruebas se leen todas las fuentes del mismo tipo (reales o de ejemplo) que la probada.
  const probada = lectura.find((f) => f.id === opciones.fuenteId);
  const fuentes = modo === 'prueba' ? lectura.filter((f) => !probada || f.esEjemplo === probada.esEjemplo) : fuentesUsables(lectura, env.MODO);
  if (modo === 'prueba' && fuentes.some((f) => f.esEjemplo) && env.MODO !== 'local') return omitir('las fuentes de ejemplo solo funcionan en local');
  if (fuentes.length === 0) return omitir('sin fuente aprobada');

  let usado = { llamadas: 0, escrituras: 0 };
  let llamadasDisponibles = Number.POSITIVE_INFINITY;
  if (modo !== 'prueba') {
    const dia = ahora.toISOString().slice(0, 10);
    usado = await presupuestoUsado(db, dia);
    if (usado.llamadas >= Number(env.MAXIMO_LLAMADAS_DIA) || usado.escrituras + 2 > Number(env.MAXIMO_ESCRITURAS_DIA)) {
      await registrarIncidencia(db, colector.servicio, 'Presupuesto diario de recolección agotado', ahora);
      return omitir('presupuesto agotado');
    }
    llamadasDisponibles = Number(env.MAXIMO_LLAMADAS_DIA) - usado.llamadas;
    const propio = presupuestoPropio(env, colector);
    if (propio) {
      const delServicio = await presupuestoServicioUsado(db, colector.servicio, dia);
      // Sin llamadas propias no hay nada que hacer; sin escrituras propias tampoco tiene sentido leer.
      if (delServicio.llamadas >= propio.llamadas || delServicio.escrituras >= propio.escrituras) return omitir('presupuesto del servicio agotado');
      llamadasDisponibles = Math.min(llamadasDisponibles, propio.llamadas - delServicio.llamadas);
    }
  }
  if (modo === 'ciclo') {
    const ultima = opciones.ultima === undefined ? await ultimaCorrecta(db, colector.servicio) : opciones.ultima;
    if (ultima && ahora.getTime() - ultima.getTime() < colector.actualizacionMinutos * 60_000) return omitir('no le toca');
  }

  // Bloqueo contra solapes: la ejecución abierta caduca tras todas las lecturas posibles.
  const idEjecucion = modo === 'prueba' ? null : await abrirEjecucion(db, colector.servicio, ahora, 8 * (TIMEOUT_MS + 31_000));
  if (modo !== 'prueba' && !idEjecucion) return omitir('ejecución solapada');

  const lecturasOriginales = new Map(fuentes.map((f) => [f.id, structuredClone(f.lecturas)]));
  const usos = new Map<string, Uso>();
  const usoDe = (id: string): Uso => {
    let u = usos.get(id);
    if (!u) usos.set(id, (u = { llamadas: 0, nuevas: 0, sinCambios: 0 }));
    return u;
  };
  let llamadas = 0;
  const avisos: string[] = [];
  const incidencias: string[] = [];

  const comprobarRobots = async (fuente: FuenteColector, url: URL) => {
    const caducado = !fuente.robotsComprobadoEn || ahora.getTime() - Date.parse(fuente.robotsComprobadoEn) > VIGENCIA_ROBOTS_MS;
    if (modo === 'prueba' || caducado || fuente.robots === 'sin_comprobar' || fuente.robots === 'error') {
      llamadas++;
      usoDe(fuente.id).llamadas++;
      try {
        const robots = await obtenerTextoSeguro(`https://${url.hostname}/robots.txt`, {
          hostsPermitidos: [url.hostname],
          timeoutMs: TIMEOUT_MS,
          maximoBytes: 262_144,
          tiposContenido: ['text/plain', ''],
          admitir404: true,
          fetch: herramientas.fetch,
        });
        const propia = new URL(fuente.url);
        fuente.robots = robots.estado === 404 || robotsPermite(robots.texto, propia.pathname + propia.search) ? 'permitido' : 'bloqueado';
      } catch (error) {
        fuente.robots = 'error';
        fuente.robotsComprobadoEn = ahora.toISOString();
        throw new ErrorRobots(`robots.txt no disponible (${sanear(error)}); no se lee la fuente`);
      }
      fuente.robotsComprobadoEn = ahora.toISOString();
    }
    if (fuente.robots === 'bloqueado') {
      usoDe(fuente.id).bloqueada = true;
      throw new ErrorRobots('robots.txt no permite leer esta fuente');
    }
  };

  const leer = async (fuente: FuenteColector, destino: URL, o: OpcionesLecturaColector): Promise<LecturaColector> => {
    const uso = usoDe(fuente.id);
    try {
      const motivoUrl = motivoUrlNoPermitida(destino.toString());
      if (motivoUrl) throw new ErrorRed(motivoUrl, false);
      if ((fuente.esEjemplo || destino.hostname === HOST_FIXTURES) && env.MODO !== 'local') throw new ErrorRed('Las fuentes de ejemplo solo funcionan en local.', false);
      const base = new URL(fuente.url);
      // El destino solo puede variar la ruta o los parámetros de la fuente registrada.
      if (destino.hostname !== base.hostname) throw new ErrorRed('El destino no pertenece a la fuente registrada.', false);
      await comprobarRobots(fuente, destino);

      const condicional = o.condicional !== false && modo !== 'prueba';
      const previo = fuente.lecturas[o.clave];
      if (condicional && previo?.expira && Date.parse(previo.expira) > ahora.getTime()) {
        uso.sinCambios++;
        return { estado: 'sin_cambios', motivo: 'vigente' };
      }
      const respuesta = await conReintentos(
        () => {
          llamadas++;
          uso.llamadas++;
          return obtenerTextoSeguro(destino.toString(), {
            hostsPermitidos: [destino.hostname],
            timeoutMs: TIMEOUT_MS,
            maximoBytes: o.maximoBytes,
            tiposContenido: o.tipos,
            ...(o.cabeceras && { cabeceras: o.cabeceras }),
            fetch: herramientas.fetch,
            ...(condicional && !o.sinValidadores && previo && (previo.etag || previo.ultimaModificacion) && { condicional: { etag: previo.etag ?? null, ultimaModificacion: previo.ultimaModificacion ?? null } }),
          });
        },
        2,
        herramientas.esperar,
      );
      const minimo = o.minimoMinutos ?? 60;
      if (respuesta.estado === 304) {
        uso.sinCambios++;
        fuente.lecturas[o.clave] = { ...previo, expira: calcularExpira(respuesta.expira, ahora, minimo) };
        return { estado: 'sin_cambios', motivo: 'no_modificado' };
      }
      uso.nuevas++;
      fuente.lecturas[o.clave] = {
        ...(respuesta.etag && { etag: respuesta.etag }),
        ...(respuesta.ultimaModificacion && { ultimaModificacion: respuesta.ultimaModificacion }),
        expira: calcularExpira(respuesta.expira, ahora, minimo),
      };
      return { estado: 'nueva', texto: respuesta.texto, url: destino.toString() };
    } catch (error) {
      uso.error = sanear(error);
      throw error;
    }
  };

  const contexto: ContextoColector = {
    ahora,
    modo,
    entorno: env.MODO,
    fuentes,
    fuente: (id) => fuentes.find((f) => f.id === id),
    leer,
    llamadasRestantes: () => llamadasDisponibles - llamadas,
    secreto: (nombre) => (nombre.startsWith('CLAVE_') ? (env as unknown as Record<string, string | undefined>)[nombre] : undefined),
    anterior: (segmento) => env.DATOS_KV.get(`datos:1:${colector.servicio}:${segmento}`, 'json'),
    avisar: (t) => void avisos.push(t),
    incidencia: (t) => void incidencias.push(t),
    descartarLectura: (fuente, clave) => {
      const original = lecturasOriginales.get(fuente.id)?.[clave];
      fuente.lecturas = Object.fromEntries(Object.entries(fuente.lecturas).filter(([k]) => k !== clave));
      if (original) fuente.lecturas[clave] = original;
    },
  };

  let error: string | undefined;
  try {
    const salidas = await colector.recopilar(contexto);
    if (salidas.length === 0) {
      // Todas las lecturas confirmaron «sin cambios»: nada que escribir.
      resumen.resultado = 'sin_cambios';
    }
    const muestras: unknown[] = [];
    for (const salida of salidas) {
      const usadas = salida.fuentesUsadas.map((id) => fuentes.find((f) => f.id === id)).filter((f): f is FuenteColector => Boolean(f));
      const base = Date.parse(salida.fechaActualizacion);
      // Incluye el día de los datos: una instantánea sin cambios se reescribe una vez al día y no parece caducada.
      const versionDatos = `${colector.servicio}-${await huella([salida.datos, salida.fechaActualizacion.slice(0, 10)])}`;
      const instantanea = colector.esquemaInstantanea.parse({
        version: 1,
        servicio: colector.servicio,
        segmento: salida.segmento,
        versionDatos,
        fechaActualizacion: salida.fechaActualizacion,
        fechaCaducidad: new Date(base + colector.vigenciaSegundos * 1000).toISOString(),
        fechaLimite: new Date(base + colector.antiguedadMaximaSegundos * 1000).toISOString(),
        esFixture: usadas.length > 0 && usadas.every((f) => f.esEjemplo),
        fuentes: usadas.map((f) => ({ nombre: f.nombre, enlace: f.urlSitio, atribucion: f.esEjemplo ? 'Datos de ejemplo (fixture local), sin validez real' : f.atribucion || f.nombre })),
        datos: salida.datos,
      }) as { versionDatos: string; esFixture: boolean };
      const texto = JSON.stringify(instantanea);
      if (modo === 'prueba') {
        const actual = (await env.DATOS_KV.get(`datos:1:${colector.servicio}:${salida.segmento}`, 'json')) as { versionDatos?: string } | null;
        resumen.instantaneas.push({ segmento: salida.segmento, versionDatos, cambiaria: actual?.versionDatos !== versionDatos, esFixture: instantanea.esFixture, fechaActualizacion: salida.fechaActualizacion, bytes: texto.length });
        muestras.push({ segmento: salida.segmento, datos: salida.datos });
        continue;
      }
      if (usado.escrituras + resumen.escrituras + 2 > Number(env.MAXIMO_ESCRITURAS_DIA)) {
        avisos.push(`Escrituras del día agotadas: «${salida.segmento}» no se publicó.`);
        continue;
      }
      const publicacion = await publicar(env.DATOS_KV, colector.servicio, salida.segmento, instantanea, { respaldo: colector.respaldo });
      resumen.escrituras += publicacion.escrituras;
      resumen.instantaneas.push({ segmento: salida.segmento, versionDatos, cambiaria: publicacion.publicada, esFixture: instantanea.esFixture, fechaActualizacion: salida.fechaActualizacion, bytes: texto.length });
    }
    if (modo === 'prueba') {
      const crudo = JSON.stringify(muestras);
      resumen.muestra = crudo.length <= MAX_MUESTRA_BYTES ? muestras : { recortada: true, inicio: crudo.slice(0, MAX_MUESTRA_BYTES) };
      resumen.resultado = 'sin_cambios';
    } else {
      resumen.resultado = resumen.instantaneas.some((i) => i.cambiaria) ? 'publicada' : 'sin_cambios';
    }
  } catch (causa) {
    error = sanear(causa);
    resumen.resultado = 'error';
    resumen.motivo = error;
  }
  // Tras un error (o en una prueba en seco) no se conserva el estado condicional: la siguiente lectura real será completa.
  if (error || modo === 'prueba') for (const f of fuentes) f.lecturas = lecturasOriginales.get(f.id) ?? f.lecturas;

  resumen.llamadas = llamadas;
  resumen.avisos = avisos;
  resumen.fuentes = [...usos].map(([id, u]) => ({
    id,
    resultado: u.bloqueada ? 'bloqueada_robots' : u.error && u.nuevas === 0 && u.sinCambios === 0 ? 'error' : u.nuevas > 0 ? 'correcta' : 'sin_cambios',
    llamadas: u.llamadas,
    robots: fuentes.find((f) => f.id === id)?.robots ?? 'sin_comprobar',
    ...(u.error && { error: u.error }),
  }));

  // Registro: estado de las fuentes (robots y lectura condicional), lecturas y cierre.
  const cierre = new Date();
  const sentencias = [
    ...fuentes.filter((f) => usos.has(f.id)).map((f) => sentenciaGuardarEstadoFuente(db, f, modo === 'prueba' ? null : ahora.toISOString())),
    ...resumen.fuentes.map((f) =>
      sentenciaRegistrarLectura(db, {
        fuenteId: f.id,
        modo,
        inicio: ahora,
        fin: cierre,
        resultado: f.resultado,
        leidos: resumen.instantaneas.length,
        aceptados: error ? 0 : resumen.instantaneas.length,
        rechazados: error ? 1 : 0,
        llamadas: f.llamadas,
        ...(f.error && { error: f.error }),
      }),
    ),
  ];
  if (sentencias.length > 0) await db.batch(sentencias);
  if (idEjecucion) {
    await cerrarEjecucion(db, idEjecucion, { fin: cierre, resultado: resumen.resultado, llamadas, escrituras: resumen.escrituras, ...(error && { error }) });
    if (error) await registrarIncidencia(db, colector.servicio, `Recolección fallida, se conserva el último válido. ${error}`, ahora);
    for (const texto of incidencias) await registrarIncidencia(db, colector.servicio, texto, ahora);
  }
  return resumen;
}

/**
 * Un pase del cron para los colectores de servicios: ejecuta como mucho
 * `maximo` de los que les toca, empezando por los que llevan más tiempo sin
 * actualizarse. Así una invocación (10 ms de CPU en el plan Free) nunca acumula
 * varios análisis de HTML.
 */
export async function ejecutarColectores(
  env: EntornoColectores,
  colectores: readonly Colector[],
  ahora: Date,
  herramientas: HerramientasColector,
  maximo: number,
): Promise<ResumenColector[]> {
  if (env.RECOLECCION_HABILITADA !== 'true') return [];
  const conUltima = await Promise.all(colectores.map(async (c) => ({ c, ultima: await ultimaCorrecta(env.REGISTRO_D1, c.servicio) })));
  const ordenados = conUltima.sort((a, b) => (a.ultima?.getTime() ?? 0) - (b.ultima?.getTime() ?? 0));
  const resultados: ResumenColector[] = [];
  let ejecutados = 0;
  for (const { c, ultima } of ordenados) {
    if (ejecutados >= maximo) break;
    const r = await ejecutarColector(env, c, ahora, herramientas, { modo: 'ciclo', ultima });
    resultados.push(r);
    if (r.resultado !== 'omitida') ejecutados++;
  }
  return resultados;
}
