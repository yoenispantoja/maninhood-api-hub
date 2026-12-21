import {
  ANTIGUEDAD_MAXIMA_BEISBOL_HORAS,
  ENVIO_MAXIMO_ANTIGUEDAD_HORAS,
  IDENTIFICADOR_FUENTE_BEISBOL,
  MAX_BYTES_INGESTA_BEISBOL,
  VIGENCIA_BEISBOL_HORAS,
  esquemaIngestaBeisbol,
  esquemaInstantaneaBeisbol,
  partesBeisbol,
  type ParteBeisbol,
} from '@maninhood/contratos';
import { Hono } from 'hono';
import { sentenciaAuditoria } from '../admin/auditoria.js';
import { secretoAdminUtilizable } from '../admin/autenticacion.js';
import { errorAdmin, okAdmin } from '../admin/respuestas.js';
import { claveInstantanea } from '../almacenamiento/instantaneas-kv.js';
import type { Entorno } from '../tipos.js';

/**
 * Ingesta de socios que EMPUJAN sus datos (hoy solo ZonaDeStrike → /v1/beisbol-cubano). No pasa por claves
 * públicas ni cuotas ni usa el secreto de administración: el socio firma cada envío con su propio secreto
 * (HMAC-SHA256 con fecha y nonce, igual que el esquema de ZonaDeStrike) y se revoca cambiando el secreto o
 * rechazando la fuente en /admin.
 *
 * Orden: secreto configurado → formato de cabeceras y fecha → tamaño → firma → nonce no repetido → JSON → esquema
 * → fuente aprobada → antigüedad del envío → idempotencia → presupuesto → escritura solo si el contenido cambió.
 * La firma cubre `fecha \n nonce \n parte \n cuerpo`.
 */
export const rutaIngesta = new Hono<Entorno>();

const HORA_MS = 3_600_000;
const MARGEN_RELOJ_S = 300;
const MARGEN_FUTURO_MS = 5 * 60_000;
/** Escrituras de KV de béisbol cubano al día (4 partes × 2 envíos = 8 normales; el proyecto entero tiene 250). */
export const MAXIMO_ESCRITURAS_BEISBOL_DIA = 24;
const ACTOR = 'zonadestrike';

/** Lee el cuerpo sin pasar de `maximo` bytes aunque no declare Content-Length. */
async function leerLimitado(peticion: Request, maximo: number): Promise<Uint8Array | null> {
  if (Number(peticion.headers.get('Content-Length') ?? 0) > maximo) return null;
  const lector = peticion.body?.getReader();
  if (!lector) return new Uint8Array();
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
  return todo;
}

const hexABytes = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (b) => Number.parseInt(b, 16));

/** Firma HMAC-SHA256 de un envío: la usan el servidor para verificar y las pruebas y el cargador para firmar. */
export async function firmarIngesta(secreto: string, fecha: string, nonce: string, parte: string, cuerpo: string): Promise<string> {
  const clave = await crypto.subtle.importKey('raw', new TextEncoder().encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const firma = new Uint8Array(await crypto.subtle.sign('HMAC', clave, new TextEncoder().encode(`${fecha}\n${nonce}\n${parte}\n${cuerpo}`)));
  return [...firma].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function firmaValida(secreto: string, fecha: string, nonce: string, parte: string, cuerpo: string, firma: string): Promise<boolean> {
  const clave = await crypto.subtle.importKey('raw', new TextEncoder().encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  // verify compara en tiempo constante.
  return crypto.subtle.verify('HMAC', clave, hexABytes(firma), new TextEncoder().encode(`${fecha}\n${nonce}\n${parte}\n${cuerpo}`));
}

async function huella(valor: unknown): Promise<string> {
  const resumen = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(valor)));
  return [...new Uint8Array(resumen)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}

rutaIngesta.post('/beisbol-cubano/:parte', async (c) => {
  c.header('Cache-Control', 'no-store');
  const secreto = c.env.SECRETO_INGESTA_ZONADESTRIKE;
  if (!secretoAdminUtilizable(secreto)) return errorAdmin(c, 503, 'INGESTA_NO_CONFIGURADA', 'La ingesta de béisbol cubano no está configurada.');
  const noAutorizado = () => errorAdmin(c, 401, 'NO_AUTORIZADO', 'La firma del envío falta o no es válida.');

  const fecha = c.req.header('X-Ingesta-Fecha') ?? '';
  const nonce = c.req.header('X-Ingesta-Nonce') ?? '';
  const firma = c.req.header('X-Ingesta-Firma') ?? '';
  const ahora = c.var.deps.reloj.ahora();
  if (!/^\d{9,12}$/.test(fecha) || Math.abs(ahora.getTime() / 1000 - Number(fecha)) > MARGEN_RELOJ_S || !/^[a-f0-9]{32}$/.test(nonce) || !/^[a-f0-9]{64}$/.test(firma)) return noAutorizado();

  const bytes = await leerLimitado(c.req.raw, MAX_BYTES_INGESTA_BEISBOL);
  if (bytes === null) return errorAdmin(c, 413, 'CUERPO_EXCESIVO', `El cuerpo supera ${MAX_BYTES_INGESTA_BEISBOL} bytes.`);
  const texto = new TextDecoder().decode(bytes);
  const parte = c.req.param('parte');
  if (!(await firmaValida(secreto, fecha, nonce, parte, texto, firma))) return noAutorizado();

  const db = c.env.REGISTRO_D1;
  // Un nonce solo vale una vez dentro de la ventana de fechas. D1, no KV: no consume el presupuesto de escrituras de KV.
  await db.prepare('DELETE FROM ingesta_nonces WHERE expira < ?').bind(ahora.toISOString()).run();
  try {
    await db.prepare('INSERT INTO ingesta_nonces (nonce, expira) VALUES (?, ?)').bind(nonce, new Date(ahora.getTime() + 2 * MARGEN_RELOJ_S * 1000).toISOString()).run();
  } catch {
    return errorAdmin(c, 409, 'ENVIO_REPETIDO', 'Ese envío ya se procesó.');
  }

  if (!(partesBeisbol as readonly string[]).includes(parte)) return errorAdmin(c, 404, 'NO_ENCONTRADO', 'Parte desconocida.');
  const nombreParte = parte as ParteBeisbol;
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    return errorAdmin(c, 400, 'JSON_NO_VALIDO', 'El cuerpo no es JSON válido.');
  }
  const analizado = esquemaIngestaBeisbol(nombreParte).safeParse(bruto);
  if (!analizado.success) {
    // Solo rutas y mensajes de Zod: nunca se devuelve el valor recibido.
    const detalles = analizado.error.issues.slice(0, 10).map((i) => ({ campo: i.path.join('.'), mensaje: i.message }));
    return errorAdmin(c, 422, 'DATOS_NO_VALIDOS', 'El envío no cumple el contrato.', detalles);
  }
  const { generadoEn, datos } = analizado.data;
  if ('jugadores' in datos && new Set(datos.jugadores.map((j) => j.id)).size !== datos.jugadores.length) return errorAdmin(c, 422, 'DATOS_NO_VALIDOS', 'Hay jugadores con el mismo id.');

  const fuente = await db.prepare('SELECT estado FROM fuentes_servicio WHERE id = ?').bind(IDENTIFICADOR_FUENTE_BEISBOL).first<{ estado: string }>();
  if (fuente?.estado !== 'aprobado') return errorAdmin(c, 409, 'FUENTE_NO_APROBADA', 'La fuente de béisbol cubano no está aprobada: el envío se rechaza.');

  const generado = Date.parse(generadoEn);
  if (generado > ahora.getTime() + MARGEN_FUTURO_MS) return errorAdmin(c, 422, 'ENVIO_DEL_FUTURO', 'generadoEn está en el futuro.');
  if (generado < ahora.getTime() - ENVIO_MAXIMO_ANTIGUEDAD_HORAS * HORA_MS) return errorAdmin(c, 422, 'ENVIO_CADUCADO', `generadoEn tiene más de ${ENVIO_MAXIMO_ANTIGUEDAD_HORAS} h.`);

  const versionDatos = `beisbol-cubano-${nombreParte}-${await huella(datos)}`;
  const clave = claveInstantanea('beisbol-cubano', nombreParte);
  const previa = esquemaInstantaneaBeisbol[nombreParte].safeParse(await c.env.DATOS_KV.get(clave, 'json'));
  const actual = previa.success ? previa.data : null;
  const auditar = (resultado: string, escrituras: number) =>
    sentenciaAuditoria(db, { actor: ACTOR, tipo: 'ingesta.beisbol-cubano', objeto: nombreParte, detalles: { resultado, escrituras, versionDatos, generadoEn }, fecha: ahora });

  if (actual) {
    const guardado = Date.parse(actual.fechaActualizacion);
    // Un envío anterior a lo ya publicado nunca retrocede los datos.
    if (actual.versionDatos !== versionDatos && generado <= guardado) return errorAdmin(c, 409, 'ENVIO_ANTERIOR', 'Ya hay datos más recientes o iguales de esta parte.');
    // Mismo contenido: solo se reescribe al consumir 3/4 de la vigencia para no malgastar escrituras de KV.
    if (actual.versionDatos === versionDatos && ahora.getTime() - guardado < 0.75 * VIGENCIA_BEISBOL_HORAS * HORA_MS) {
      await auditar('sin_cambios', 0).run();
      return okAdmin(c, { resultado: 'sin_cambios', escrituras: 0, versionDatos });
    }
  }

  const dia = ahora.toISOString().slice(0, 10);
  const usado = await db.prepare("SELECT COALESCE(SUM(escritura), 0) AS n FROM ejecuciones WHERE servicio_id = 'beisbol-cubano' AND inicio >= ?").bind(`${dia}T00:00:00.000Z`).first<{ n: number }>();
  if ((usado?.n ?? 0) >= MAXIMO_ESCRITURAS_BEISBOL_DIA) {
    c.header('Retry-After', '3600');
    await auditar('presupuesto_agotado', 0).run();
    return errorAdmin(c, 429, 'PRESUPUESTO_AGOTADO', 'Se alcanzó el máximo de escrituras de béisbol cubano de hoy; se conserva lo último publicado.');
  }

  const instantanea = {
    version: 1,
    servicio: 'beisbol-cubano',
    segmento: nombreParte,
    versionDatos,
    fechaActualizacion: generadoEn,
    fechaCaducidad: new Date(generado + VIGENCIA_BEISBOL_HORAS * HORA_MS).toISOString(),
    fechaLimite: new Date(generado + ANTIGUEDAD_MAXIMA_BEISBOL_HORAS * HORA_MS).toISOString(),
    esFixture: false,
    fuentes: [
      {
        nombre: 'Federación Cubana de Béisbol (beisbolcubano.cu), recopilada por ZonaDeStrike',
        enlace: 'https://www.beisbolcubano.cu/',
        atribucion: 'Estadísticas de la Serie Nacional de Béisbol de Cuba: Federación Cubana de Béisbol (beisbolcubano.cu), recopiladas por ZonaDeStrike',
      },
    ],
    datos,
  };
  await c.env.DATOS_KV.put(clave, JSON.stringify(esquemaInstantaneaBeisbol[nombreParte].parse(instantanea)));
  await db.batch([
    db.prepare("INSERT INTO ejecuciones (id, servicio_id, inicio, fin, resultado, llamadas, escritura) VALUES (?, 'beisbol-cubano', ?, ?, 'publicada', 0, 1)").bind(crypto.randomUUID(), ahora.toISOString(), ahora.toISOString()),
    auditar('publicada', 1),
  ]);
  return okAdmin(c, { resultado: 'publicada', escrituras: 1, versionDatos });
});
