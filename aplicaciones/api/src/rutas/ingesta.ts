import {
  ANTIGUEDAD_MAXIMA_DEPORTES_HORAS,
  IDENTIFICADOR_FUENTE_DEPORTES,
  MAX_BYTES_INGESTA,
  competicionesDeportes,
  VIGENCIA_DEPORTES_HORAS,
  esquemaIngestaDeportes,
  esquemaInstantaneaDeportes,
  type InstantaneaDeportes,
} from '@maninhood/contratos';
import { Hono } from 'hono';
import { sentenciaAuditoria } from '../admin/auditoria.js';
import { secretoAdminUtilizable, tokenValido } from '../admin/autenticacion.js';
import { errorAdmin, okAdmin } from '../admin/respuestas.js';
import { claveInstantanea } from '../almacenamiento/instantaneas-kv.js';
import type { Entorno } from '../tipos.js';

/**
 * Ingesta autenticada de socios que EMPUJAN sus datos (hoy solo ZonaDeStrike → /v1/deportes). No pasa por claves
 * públicas ni cuotas, ni usa el secreto de administración: cada socio tiene su propio secreto, revocable
 * cambiándolo o rechazando su fuente en /admin. Orden: secreto → tamaño → JSON → esquema → fuente aprobada →
 * edad del envío → presupuesto → escritura solo si el contenido cambió.
 */
export const rutaIngesta = new Hono<Entorno>();

const HORA_MS = 3_600_000;
const MARGEN_FUTURO_MS = 5 * 60_000;
/** Escrituras de KV de deportes al día (el proyecto entero tiene 250). */
export const MAXIMO_ESCRITURAS_DEPORTES_DIA = 60;
const ACTOR = 'zonadestrike';

/** Lee el cuerpo sin pasar de `maximo` bytes aunque no declare Content-Length. */
async function leerLimitado(peticion: Request, maximo: number): Promise<string | null> {
  if (Number(peticion.headers.get('Content-Length') ?? 0) > maximo) return null;
  const lector = peticion.body?.getReader();
  if (!lector) return '';
  const trozos: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > maximo) {
      await lector.cancel();
      return null;
    }
    trozos.push(value);
  }
  const todo = new Uint8Array(total);
  let posicion = 0;
  for (const t of trozos) {
    todo.set(t, posicion);
    posicion += t.byteLength;
  }
  return new TextDecoder().decode(todo);
}

async function huella(valor: unknown): Promise<string> {
  const resumen = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(valor)));
  return [...new Uint8Array(resumen)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}

rutaIngesta.post('/deportes', async (c) => {
  c.header('Cache-Control', 'no-store');
  const secreto = c.env.SECRETO_INGESTA_DEPORTES;
  if (!secretoAdminUtilizable(secreto)) return errorAdmin(c, 503, 'INGESTA_NO_CONFIGURADA', 'La ingesta de deportes no está configurada.');
  const token = /^Bearer (.+)$/.exec(c.req.header('Authorization') ?? '')?.[1];
  if (!token || !(await tokenValido(token, secreto))) return errorAdmin(c, 401, 'NO_AUTORIZADO', 'Falta el secreto de ingesta o no es válido.');

  const texto = await leerLimitado(c.req.raw, MAX_BYTES_INGESTA);
  if (texto === null) return errorAdmin(c, 413, 'CUERPO_EXCESIVO', `El cuerpo supera ${MAX_BYTES_INGESTA} bytes.`);
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    return errorAdmin(c, 400, 'JSON_NO_VALIDO', 'El cuerpo no es JSON válido.');
  }
  const analizado = esquemaIngestaDeportes.safeParse(bruto);
  if (!analizado.success) {
    // Solo rutas y mensajes de Zod: nunca se devuelve el valor recibido.
    const detalles = analizado.error.issues.slice(0, 10).map((i) => ({ campo: i.path.join('.'), mensaje: i.message }));
    return errorAdmin(c, 422, 'DATOS_NO_VALIDOS', 'El envío no cumple el contrato.', detalles);
  }
  const envio = analizado.data;
  const db = c.env.REGISTRO_D1;
  const ahora = c.var.deps.reloj.ahora();

  const fuente = await db.prepare('SELECT estado FROM fuentes_servicio WHERE id = ?').bind(IDENTIFICADOR_FUENTE_DEPORTES).first<{ estado: string }>();
  if (fuente?.estado !== 'aprobado') return errorAdmin(c, 409, 'FUENTE_NO_APROBADA', 'La fuente de deportes no está aprobada: el envío se rechaza.');

  const generado = Date.parse(envio.generadoEn);
  if (generado > ahora.getTime() + MARGEN_FUTURO_MS) return errorAdmin(c, 422, 'ENVIO_DEL_FUTURO', 'generadoEn está en el futuro.');
  if (generado < ahora.getTime() - ANTIGUEDAD_MAXIMA_DEPORTES_HORAS * HORA_MS) return errorAdmin(c, 422, 'ENVIO_CADUCADO', `generadoEn tiene más de ${ANTIGUEDAD_MAXIMA_DEPORTES_HORAS} h.`);

  const datos = {
    competicion: envio.competicion,
    deporte: competicionesDeportes[envio.competicion],
    temporada: envio.temporada,
    coberturaParcial: envio.coberturaParcial,
    encuentros: [...envio.encuentros].sort((a, b) => a.id.localeCompare(b.id)),
    posiciones: envio.posiciones,
  };
  const ids = new Set(datos.encuentros.map((e) => e.id));
  if (ids.size !== datos.encuentros.length) return errorAdmin(c, 422, 'DATOS_NO_VALIDOS', 'Hay encuentros con el mismo id.');
  const versionDatos = `deportes-${await huella(datos)}`;

  const clave = claveInstantanea('deportes', envio.competicion);
  const previa = esquemaInstantaneaDeportes.safeParse(await c.env.DATOS_KV.get(clave, 'json'));
  const actual = previa.success ? previa.data : null;
  const auditar = (resultado: string, escrituras: number) =>
    sentenciaAuditoria(db, {
      actor: ACTOR,
      tipo: 'ingesta.deportes',
      objeto: envio.competicion,
      detalles: { resultado, escrituras, encuentros: datos.encuentros.length, posiciones: datos.posiciones.length, versionDatos, generadoEn: envio.generadoEn },
      fecha: ahora,
    });

  if (actual) {
    const guardado = Date.parse(actual.fechaActualizacion);
    // Repetición o envío anterior a lo ya publicado: nunca retrocede.
    if (actual.versionDatos !== versionDatos && generado <= guardado) return errorAdmin(c, 409, 'ENVIO_ANTERIOR', 'Ya hay datos más recientes o iguales de esta competición.');
    // Mismo contenido: solo se reescribe al consumir 3/4 de la vigencia para no malgastar escrituras de KV.
    if (actual.versionDatos === versionDatos && ahora.getTime() - guardado < 0.75 * VIGENCIA_DEPORTES_HORAS * HORA_MS) {
      await auditar('sin_cambios', 0).run();
      return okAdmin(c, { resultado: 'sin_cambios', escrituras: 0, versionDatos });
    }
  }

  const dia = ahora.toISOString().slice(0, 10);
  const usado = await db.prepare("SELECT COALESCE(SUM(escritura), 0) AS n FROM ejecuciones WHERE servicio_id = 'deportes' AND inicio >= ?").bind(`${dia}T00:00:00.000Z`).first<{ n: number }>();
  if ((usado?.n ?? 0) >= MAXIMO_ESCRITURAS_DEPORTES_DIA) {
    c.header('Retry-After', '3600');
    await auditar('presupuesto_agotado', 0).run();
    return errorAdmin(c, 429, 'PRESUPUESTO_AGOTADO', 'Se alcanzó el máximo de escrituras de deportes de hoy; se conserva lo último publicado.');
  }

  const instantanea: InstantaneaDeportes = {
    version: 1,
    servicio: 'deportes',
    segmento: envio.competicion,
    versionDatos,
    fechaActualizacion: envio.generadoEn,
    fechaCaducidad: new Date(generado + VIGENCIA_DEPORTES_HORAS * HORA_MS).toISOString(),
    fechaLimite: new Date(generado + ANTIGUEDAD_MAXIMA_DEPORTES_HORAS * HORA_MS).toISOString(),
    esFixture: false,
    fuentes: [{ nombre: envio.fuente.nombre, enlace: envio.fuente.enlace, atribucion: envio.fuente.nombre }],
    datos,
  };
  await c.env.DATOS_KV.put(clave, JSON.stringify(esquemaInstantaneaDeportes.parse(instantanea)));
  await db.batch([
    db.prepare("INSERT INTO ejecuciones (id, servicio_id, inicio, fin, resultado, llamadas, escritura) VALUES (?, 'deportes', ?, ?, 'publicada', 0, 1)").bind(crypto.randomUUID(), ahora.toISOString(), ahora.toISOString()),
    auditar('publicada', 1),
  ]);
  return okAdmin(c, { resultado: 'publicada', escrituras: 1, versionDatos });
});
