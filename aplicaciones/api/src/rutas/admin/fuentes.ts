import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { esquemaDatosFuenteNoticias, esquemaDatosRegla, estadosFuenteNoticias, patronIdFuente, type FuenteNoticias } from '@maninhood/contratos';
import { ENFRIAMIENTO_APROBAR_MASIVO_S, ENFRIAMIENTO_PROBAR_S, enfriamiento } from '../../admin/enfriamiento.js';
import { sentenciaAuditoria } from '../../admin/auditoria.js';
import { errorAdmin, leerCuerpo, okAdmin } from '../../admin/respuestas.js';
import { listarFuentes, listarReglas, obtenerFuente, sentenciaActualizarFuente, sentenciaCrearFuente, sentenciaGuardarRegla } from '../../motor/fuentes-d1.js';
import type { Entorno } from '../../tipos.js';

/** Registro de fuentes de recopilación y reglas de clasificación. */
export const rutaAdminFuentes = new Hono<Entorno>();

rutaAdminFuentes.get('/fuentes', async (c) => okAdmin(c, await listarFuentes(c.env.REGISTRO_D1)));

rutaAdminFuentes.get('/fuentes/:id', async (c) => {
  const fuente = await obtenerFuente(c.env.REGISTRO_D1, c.req.param('id'));
  return fuente ? okAdmin(c, fuente) : errorAdmin(c, 404, 'NO_ENCONTRADO', 'No existe esa fuente.');
});

rutaAdminFuentes.post('/fuentes', async (c) => {
  const cuerpo = await leerCuerpo(c, z.object({ id: z.string().regex(patronIdFuente), datos: esquemaDatosFuenteNoticias }));
  if ('respuesta' in cuerpo) return cuerpo.respuesta;
  const { id, datos } = cuerpo.datos;
  const db = c.env.REGISTRO_D1;
  const repetida = await db.prepare('SELECT id FROM fuentes_noticias WHERE id = ? OR url_feed = ?').bind(id, datos.urlFeed).first();
  if (repetida) return errorAdmin(c, 409, 'YA_EXISTE', 'Ya existe una fuente con ese identificador o esa URL.');
  const ahora = c.var.deps.reloj.ahora();
  await db.batch([
    sentenciaCrearFuente(db, id, datos, ahora.toISOString()),
    sentenciaAuditoria(db, { actor: c.var.actor, tipo: 'fuente.crear', objeto: id, detalles: { urlFeed: datos.urlFeed }, fecha: ahora }),
  ]);
  return okAdmin(c, await obtenerFuente(db, id), 201);
});

rutaAdminFuentes.put('/fuentes/:id', async (c) => {
  const db = c.env.REGISTRO_D1;
  const actual = await obtenerFuente(db, c.req.param('id'));
  if (!actual) return errorAdmin(c, 404, 'NO_ENCONTRADO', 'No existe esa fuente.');
  const cuerpo = await leerCuerpo(c, esquemaDatosFuenteNoticias);
  if ('respuesta' in cuerpo) return cuerpo.respuesta;
  const ahora = c.var.deps.reloj.ahora();
  await db.batch([
    sentenciaActualizarFuente(db, actual.id, cuerpo.datos, ahora.toISOString()),
    sentenciaAuditoria(db, { actor: c.var.actor, tipo: 'fuente.editar', objeto: actual.id, fecha: ahora }),
  ]);
  return okAdmin(c, await obtenerFuente(db, actual.id));
});

/**
 * Una fuente solo se aprueba con sus términos revisados: un resumen de lo que dicen
 * y, o bien la URL de la página, o bien la constancia de que ya se buscó y no existe
 * (la revisión previa deja su veredicto). Las de ejemplo no llevan términos.
 */
function motivoNoAprobable(f: FuenteNoticias): string | null {
  if (f.esEjemplo) return null;
  if (f.notasTerminos.length < 20 || (!f.urlTerminos && !f.recomendacion)) {
    return 'Para aprobar, registra la URL de los términos y un resumen de lo que permiten.';
  }
  return null;
}

rutaAdminFuentes.post('/fuentes/:id/estado', async (c) => {
  const db = c.env.REGISTRO_D1;
  const actual = await obtenerFuente(db, c.req.param('id'));
  if (!actual) return errorAdmin(c, 404, 'NO_ENCONTRADO', 'No existe esa fuente.');
  const cuerpo = await leerCuerpo(
    c,
    z.object({ estado: z.enum(estadosFuenteNoticias), motivo: z.string().trim().max(500).optional(), confirmarNoRecomendada: z.boolean().optional() }),
  );
  if ('respuesta' in cuerpo) return cuerpo.respuesta;
  const { estado, motivo, confirmarNoRecomendada } = cuerpo.datos;
  if (estado === 'aprobado') {
    const motivoRechazo = motivoNoAprobable(actual);
    if (motivoRechazo) return errorAdmin(c, 409, 'TERMINOS_SIN_REVISAR', motivoRechazo);
    // Una fuente cuyos términos la desaconsejan solo se aprueba con una confirmación explícita.
    if (actual.recomendacion === 'no_recomendada' && !confirmarNoRecomendada) {
      return errorAdmin(c, 409, 'FUENTE_NO_RECOMENDADA', 'Los términos de esta fuente no recomiendan usarla. Para aprobarla igualmente, confírmalo de forma expresa.');
    }
  }
  const ahora = c.var.deps.reloj.ahora();
  await db.batch([
    db.prepare('UPDATE fuentes_noticias SET estado = ?, actualizado_en = ? WHERE id = ?').bind(estado, ahora.toISOString(), actual.id),
    sentenciaAuditoria(db, {
      actor: c.var.actor,
      tipo: 'fuente.estado',
      objeto: actual.id,
      detalles: { desde: actual.estado, hasta: estado, motivo, ...(confirmarNoRecomendada && estado === 'aprobado' && { confirmoNoRecomendada: true }) },
      fecha: ahora,
    }),
  ]);
  return okAdmin(c, await obtenerFuente(db, actual.id));
});

/**
 * Aprobación en bloque de las fuentes pendientes que la revisión de términos
 * recomienda. Nunca incluye las «no recomendadas» ni las de ejemplo. Con
 * `incluirConReservas`, suma las «con reservas» que tienen página de términos vista.
 */
rutaAdminFuentes.post('/fuentes/aprobar-recomendadas', async (c) => {
  const cuerpo = await leerCuerpo(c, z.object({ incluirConReservas: z.boolean().optional() }));
  if ('respuesta' in cuerpo) return cuerpo.respuesta;
  const espera = await enfriamiento(c, 'fuentes.aprobar_recomendadas', null, ENFRIAMIENTO_APROBAR_MASIVO_S);
  if (espera) return espera;
  const db = c.env.REGISTRO_D1;
  const conReservas = cuerpo.datos.incluirConReservas === true;
  const elegibles = (await listarFuentes(db)).filter(
    (f) =>
      f.estado === 'pendiente' &&
      !f.esEjemplo &&
      motivoNoAprobable(f) === null &&
      (f.recomendacion === 'recomendada' || (conReservas && f.recomendacion === 'con_reservas' && f.urlTerminos !== null)),
  );
  const ahora = c.var.deps.reloj.ahora();
  const sentencias = elegibles.flatMap((f) => [
    db.prepare("UPDATE fuentes_noticias SET estado = 'aprobado', actualizado_en = ? WHERE id = ? AND estado = 'pendiente'").bind(ahora.toISOString(), f.id),
    sentenciaAuditoria(db, { actor: c.var.actor, tipo: 'fuente.estado', objeto: f.id, detalles: { desde: 'pendiente', hasta: 'aprobado', via: 'aprobar-recomendadas', recomendacion: f.recomendacion }, fecha: ahora }),
  ]);
  sentencias.push(
    sentenciaAuditoria(db, { actor: c.var.actor, tipo: 'fuentes.aprobar_recomendadas', objeto: null, detalles: { aprobadas: elegibles.map((f) => f.id), incluirConReservas: conReservas }, fecha: ahora }),
  );
  await db.batch(sentencias);
  return okAdmin(c, { aprobadas: elegibles.map((f) => ({ id: f.id, nombre: f.nombre })) });
});

/** Pide al recolector una acción y reenvía su respuesta (o un 502 si no responde). */
export async function delegarEnRecolector(
  c: Context<Entorno>,
  accion: Parameters<Entorno['Variables']['deps']['recolector']['ejecutar']>[0],
  cuerpo: Record<string, unknown>,
): Promise<Response> {
  try {
    const respuesta = await c.var.deps.recolector.ejecutar(accion, cuerpo);
    c.header('Cache-Control', 'no-store');
    return c.json(respuesta.cuerpo as Record<string, unknown>, respuesta.estado as 200);
  } catch (causa) {
    console.error('Recolector no disponible', { idPeticion: c.var.idPeticion, causa });
    return errorAdmin(c, 502, 'RECOLECTOR_NO_DISPONIBLE', 'El Worker de recolectores no responde. En local, arráncalo con npm run dev:recolectores.');
  }
}

rutaAdminFuentes.post('/fuentes/:id/probar', async (c) => {
  const id = c.req.param('id');
  if (!(await obtenerFuente(c.env.REGISTRO_D1, id))) return errorAdmin(c, 404, 'NO_ENCONTRADO', 'No existe esa fuente.');
  const espera = await enfriamiento(c, 'fuente.probar', id, ENFRIAMIENTO_PROBAR_S);
  if (espera) return espera;
  await sentenciaAuditoria(c.env.REGISTRO_D1, { actor: c.var.actor, tipo: 'fuente.probar', objeto: id, fecha: c.var.deps.reloj.ahora() }).run();
  return delegarEnRecolector(c, 'probar-fuente', { fuenteId: id });
});

rutaAdminFuentes.get('/reglas', async (c) => okAdmin(c, await listarReglas(c.env.REGISTRO_D1)));

async function guardarRegla(c: Context<Entorno>, id: string, nueva: boolean): Promise<Response> {
  const cuerpo = await leerCuerpo(c, esquemaDatosRegla);
  if ('respuesta' in cuerpo) return cuerpo.respuesta;
  const db = c.env.REGISTRO_D1;
  const ahora = c.var.deps.reloj.ahora();
  try {
    await db.batch([
      sentenciaGuardarRegla(db, id, cuerpo.datos),
      sentenciaAuditoria(db, { actor: c.var.actor, tipo: nueva ? 'regla.crear' : 'regla.editar', objeto: id, detalles: { ...cuerpo.datos }, fecha: ahora }),
    ]);
  } catch {
    return errorAdmin(c, 409, 'YA_EXISTE', 'Ya existe una regla con ese tipo, valor y categoría.');
  }
  return okAdmin(c, (await listarReglas(db)).find((r) => r.id === id), nueva ? 201 : 200);
}

rutaAdminFuentes.post('/reglas', (c) => guardarRegla(c, `r-${crypto.randomUUID().slice(0, 8)}`, true));

rutaAdminFuentes.put('/reglas/:id', async (c) => {
  const existe = await c.env.REGISTRO_D1.prepare('SELECT 1 FROM reglas_clasificacion WHERE id = ?').bind(c.req.param('id')).first();
  return existe ? guardarRegla(c, c.req.param('id'), false) : errorAdmin(c, 404, 'NO_ENCONTRADO', 'No existe esa regla.');
});

rutaAdminFuentes.delete('/reglas/:id', async (c) => {
  const db = c.env.REGISTRO_D1;
  const id = c.req.param('id');
  const ahora = c.var.deps.reloj.ahora();
  const [borrado] = await db.batch([
    db.prepare('DELETE FROM reglas_clasificacion WHERE id = ?').bind(id),
    sentenciaAuditoria(db, { actor: c.var.actor, tipo: 'regla.borrar', objeto: id, fecha: ahora }),
  ]);
  return borrado?.meta.changes === 1 ? okAdmin(c, { id }) : errorAdmin(c, 404, 'NO_ENCONTRADO', 'No existe esa regla.');
});
