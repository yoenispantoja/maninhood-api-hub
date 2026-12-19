import { Hono } from 'hono';
import { z } from 'zod';
import { patronIdFuente } from '@maninhood/contratos';
import { sentenciaAuditoria } from '../../admin/auditoria.js';
import { ENFRIAMIENTO_EJECUTAR_S, ENFRIAMIENTO_PUBLICAR_S, ENFRIAMIENTO_RECOPILAR_PUBLICAR_S, enfriamiento } from '../../admin/enfriamiento.js';
import { errorAdmin, leerCuerpo, okAdmin } from '../../admin/respuestas.js';
import { regenerarManifiesto } from '../../motor/manifiesto.js';
import type { Entorno } from '../../tipos.js';
import { delegarEnRecolector } from './fuentes.js';

/** Operación: recopilar ahora, previsualizar y publicar la edición, registros y auditoría. */
export const rutaAdminOperacion = new Hono<Entorno>();

rutaAdminOperacion.post('/noticias/ejecutar', async (c) => {
  const cuerpo = await leerCuerpo(c, z.object({ fuenteId: z.string().regex(patronIdFuente).optional(), forzar: z.boolean().optional() }));
  if ('respuesta' in cuerpo) return cuerpo.respuesta;
  // «forzar» salta el enfriamiento solo en local (para probar sin esperar).
  if (!(cuerpo.datos.forzar && c.env.MODO === 'local')) {
    const espera = await enfriamiento(c, 'noticias.ejecutar', cuerpo.datos.fuenteId ?? null, ENFRIAMIENTO_EJECUTAR_S);
    if (espera) return espera;
  }
  await sentenciaAuditoria(c.env.REGISTRO_D1, { actor: c.var.actor, tipo: 'noticias.ejecutar', objeto: cuerpo.datos.fuenteId ?? null, fecha: c.var.deps.reloj.ahora() }).run();
  return delegarEnRecolector(c, 'ejecutar', cuerpo.datos.fuenteId ? { fuenteId: cuerpo.datos.fuenteId } : {});
});

rutaAdminOperacion.post('/noticias/vista-previa', (c) => delegarEnRecolector(c, 'vista-previa', {}));

rutaAdminOperacion.post('/noticias/publicar', async (c) => {
  const espera = await enfriamiento(c, 'noticias.publicar', 'noticias', ENFRIAMIENTO_PUBLICAR_S);
  if (espera) return espera;
  await sentenciaAuditoria(c.env.REGISTRO_D1, { actor: c.var.actor, tipo: 'noticias.publicar', objeto: 'noticias', fecha: c.var.deps.reloj.ahora() }).run();
  return delegarEnRecolector(c, 'publicar-edicion', {});
});

/**
 * «Publicar noticias ahora»: recopila, calcula la vista previa y publica la edición
 * en una sola acción, y devuelve un resumen. Se detiene en el primer paso que falle
 * (nada se publica a medias) y comparte un único enfriamiento.
 */
rutaAdminOperacion.post('/noticias/recopilar-y-publicar', async (c) => {
  const cuerpo = await leerCuerpo(c, z.object({ forzar: z.boolean().optional() }));
  if ('respuesta' in cuerpo) return cuerpo.respuesta;
  if (!(cuerpo.datos.forzar && c.env.MODO === 'local')) {
    const espera = await enfriamiento(c, 'noticias.recopilar_publicar', 'noticias', ENFRIAMIENTO_RECOPILAR_PUBLICAR_S);
    if (espera) return espera;
  }
  await sentenciaAuditoria(c.env.REGISTRO_D1, { actor: c.var.actor, tipo: 'noticias.recopilar_publicar', objeto: 'noticias', fecha: c.var.deps.reloj.ahora() }).run();
  const datos = (r: { cuerpo: unknown }) => (r.cuerpo as { datos?: unknown } | null)?.datos;
  try {
    const recopilacion = await c.var.deps.recolector.ejecutar('ejecutar', {});
    if (recopilacion.estado >= 400) return errorAdmin(c, 502, 'RECOPILACION_FALLIDA', 'No se pudieron leer las fuentes. Inténtalo de nuevo en unos minutos.');
    const vista = await c.var.deps.recolector.ejecutar('vista-previa', {});
    if (vista.estado >= 400) return errorAdmin(c, 502, 'VISTA_PREVIA_FALLIDA', 'Se leyeron las fuentes, pero no se pudo preparar la edición.');
    const publicacion = await c.var.deps.recolector.ejecutar('publicar-edicion', {});
    if (publicacion.estado >= 400) return errorAdmin(c, 502, 'PUBLICACION_FALLIDA', 'Se prepararon las noticias, pero no se pudieron publicar.');
    return okAdmin(c, { recopilacion: datos(recopilacion), vistaPrevia: datos(vista), publicacion: datos(publicacion) });
  } catch (causa) {
    console.error('Recolector no disponible', { idPeticion: c.var.idPeticion, causa });
    return errorAdmin(c, 502, 'RECOLECTOR_NO_DISPONIBLE', 'El Worker de recolectores no responde. En local, arráncalo con npm run dev:recolectores.');
  }
});

rutaAdminOperacion.post('/catalogo/regenerar', async (c) => {
  const ahora = c.var.deps.reloj.ahora();
  const manifiesto = await regenerarManifiesto(c.env.REGISTRO_D1, c.env.DATOS_KV, ahora);
  await sentenciaAuditoria(c.env.REGISTRO_D1, { actor: c.var.actor, tipo: 'catalogo.regenerar', objeto: null, fecha: ahora }).run();
  return okAdmin(c, manifiesto);
});

const limite = (texto: string | undefined) => Math.min(Math.max(Number(texto) || 50, 1), 200);

rutaAdminOperacion.get('/ejecuciones', async (c) => {
  const fuente = c.req.query('fuente');
  const db = c.env.REGISTRO_D1;
  const porFuente = fuente
    ? db.prepare('SELECT * FROM ejecuciones_fuente WHERE fuente_id = ? ORDER BY inicio DESC LIMIT ?').bind(fuente, limite(c.req.query('limite')))
    : db.prepare('SELECT * FROM ejecuciones_fuente ORDER BY inicio DESC LIMIT ?').bind(limite(c.req.query('limite')));
  const [lecturas, ciclos] = await db.batch([porFuente, db.prepare('SELECT * FROM ejecuciones ORDER BY inicio DESC LIMIT 30')]);
  return okAdmin(c, { lecturas: lecturas?.results ?? [], ciclos: ciclos?.results ?? [] });
});

rutaAdminOperacion.get('/incidencias', async (c) => {
  const { results } = await c.env.REGISTRO_D1.prepare('SELECT * FROM incidencias ORDER BY fecha DESC LIMIT ?').bind(limite(c.req.query('limite'))).all();
  return okAdmin(c, results);
});

rutaAdminOperacion.get('/auditoria', async (c) => {
  const { results } = await c.env.REGISTRO_D1.prepare('SELECT * FROM eventos_auditoria ORDER BY fecha DESC LIMIT ?').bind(limite(c.req.query('limite'))).all();
  return okAdmin(c, results.map((e) => ({ ...e, detalles_sanitizados: e['detalles_sanitizados'] ? JSON.parse(String(e['detalles_sanitizados'])) : null })));
});
