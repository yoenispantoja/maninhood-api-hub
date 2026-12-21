import { Hono } from 'hono';
import { z } from 'zod';
import { segmentoRetirablePorFuente, esquemaDatosFuenteServicio, esquemaFuenteServicio, estadosFuenteNoticias, patronIdFuenteServicio, patronIdServicio, type FuenteServicio } from '@maninhood/contratos';
import { sentenciaAuditoria } from '../../admin/auditoria.js';
import { ENFRIAMIENTO_EJECUTAR_S, ENFRIAMIENTO_PROBAR_S, enfriamiento } from '../../admin/enfriamiento.js';
import { errorAdmin, leerCuerpo, okAdmin } from '../../admin/respuestas.js';
import type { Entorno } from '../../tipos.js';
import { delegarEnRecolector } from './fuentes.js';

/**
 * Fuentes de los servicios con colector (tiempo, efemérides, tasas, apagones…):
 * revisar, aprobar/pausar, probar en seco y recopilar ahora. Mismas reglas que
 * las fuentes de noticias: toda fuente nace pendiente y solo las aprobadas se leen.
 */
export const rutaAdminFuentesServicio = new Hono<Entorno>();

interface Fila {
  id: string;
  servicio_id: string;
  rol: string;
  nombre: string;
  url: string;
  url_sitio: string;
  url_terminos: string | null;
  formato: string;
  licencia: string;
  atribucion: string;
  notas_terminos: string;
  estado: string;
  es_ejemplo: number;
  robots: string;
  robots_comprobado_en: string | null;
  ultima_lectura_en: string | null;
  actualizado_en: string;
}

const aFuente = (f: Fila): FuenteServicio =>
  esquemaFuenteServicio.parse({
    id: f.id, servicioId: f.servicio_id, rol: f.rol, nombre: f.nombre, url: f.url, urlSitio: f.url_sitio, urlTerminos: f.url_terminos,
    formato: f.formato, licencia: f.licencia, atribucion: f.atribucion, notasTerminos: f.notas_terminos, estado: f.estado,
    esEjemplo: f.es_ejemplo === 1, robots: f.robots, robotsComprobadoEn: f.robots_comprobado_en, ultimaLecturaEn: f.ultima_lectura_en, actualizadoEn: f.actualizado_en,
  });

async function obtener(db: D1Database, id: string): Promise<FuenteServicio | null> {
  const fila = await db.prepare('SELECT * FROM fuentes_servicio WHERE id = ?').bind(id).first<Fila>();
  return fila ? aFuente(fila) : null;
}

rutaAdminFuentesServicio.get('/fuentes-servicio', async (c) => {
  const servicio = c.req.query('servicio');
  const consulta = servicio
    ? c.env.REGISTRO_D1.prepare('SELECT * FROM fuentes_servicio WHERE servicio_id = ? ORDER BY servicio_id, rol, id').bind(servicio)
    : c.env.REGISTRO_D1.prepare('SELECT * FROM fuentes_servicio ORDER BY servicio_id, rol, id');
  const { results } = await consulta.all<Fila>();
  return okAdmin(c, results.map(aFuente));
});

rutaAdminFuentesServicio.put('/fuentes-servicio/:id', async (c) => {
  const db = c.env.REGISTRO_D1;
  const actual = await obtener(db, c.req.param('id'));
  if (!actual) return errorAdmin(c, 404, 'NO_ENCONTRADO', 'No existe esa fuente.');
  const cuerpo = await leerCuerpo(c, esquemaDatosFuenteServicio);
  if ('respuesta' in cuerpo) return cuerpo.respuesta;
  const d = cuerpo.datos;
  const ahora = c.var.deps.reloj.ahora();
  // Cambiar dónde se lee o qué permiten los términos invalida la aprobación anterior.
  const cambioSensible = d.url !== actual.url || d.urlTerminos !== actual.urlTerminos || d.licencia !== actual.licencia;
  await db.batch([
    db
      .prepare(
        `UPDATE fuentes_servicio SET nombre = ?, url = ?, url_sitio = ?, url_terminos = ?, licencia = ?, atribucion = ?, notas_terminos = ?,
           estado = CASE WHEN ?8 = 1 AND estado = 'aprobado' THEN 'pendiente' ELSE estado END,
           robots = CASE WHEN ?8 = 1 THEN 'sin_comprobar' ELSE robots END, robots_comprobado_en = CASE WHEN ?8 = 1 THEN NULL ELSE robots_comprobado_en END,
           lecturas_json = CASE WHEN ?8 = 1 THEN '{}' ELSE lecturas_json END, actualizado_en = ?9 WHERE id = ?10`,
      )
      .bind(d.nombre, d.url, d.urlSitio, d.urlTerminos, d.licencia, d.atribucion, d.notasTerminos, cambioSensible ? 1 : 0, ahora.toISOString(), actual.id),
    sentenciaAuditoria(db, { actor: c.var.actor, tipo: 'fuente-servicio.editar', objeto: actual.id, fecha: ahora }),
  ]);
  return okAdmin(c, await obtener(db, actual.id));
});

rutaAdminFuentesServicio.post('/fuentes-servicio/:id/estado', async (c) => {
  const db = c.env.REGISTRO_D1;
  const actual = await obtener(db, c.req.param('id'));
  if (!actual) return errorAdmin(c, 404, 'NO_ENCONTRADO', 'No existe esa fuente.');
  const cuerpo = await leerCuerpo(c, z.object({ estado: z.enum(estadosFuenteNoticias), motivo: z.string().trim().max(500).optional() }));
  if ('respuesta' in cuerpo) return cuerpo.respuesta;
  const { estado, motivo } = cuerpo.datos;
  if (estado === 'aprobado' && actual.formato === 'enlace') return errorAdmin(c, 409, 'SOLO_ENLACE', 'Esta fuente es solo un enlace de referencia: no se lee ni se aprueba.');
  // Las fuentes vienen con su URL de términos y un resumen ya registrados: aprobar es un solo paso.
  if (estado === 'aprobado' && !actual.esEjemplo && (!actual.urlTerminos || actual.notasTerminos.length < 20)) {
    return errorAdmin(c, 409, 'TERMINOS_SIN_REVISAR', 'Faltan los términos de uso de esta fuente; edítala antes de aprobarla.');
  }
  const ahora = c.var.deps.reloj.ahora();
  await db.batch([
    db.prepare('UPDATE fuentes_servicio SET estado = ?, actualizado_en = ? WHERE id = ?').bind(estado, ahora.toISOString(), actual.id),
    sentenciaAuditoria(db, { actor: c.var.actor, tipo: 'fuente-servicio.estado', objeto: actual.id, detalles: { desde: actual.estado, hasta: estado, motivo }, fecha: ahora }),
  ]);
  // La API pública solo lee KV: retirar una fuente con segmento propio borra su instantánea para que deje de servirse al instante.
  const segmento = segmentoRetirablePorFuente[actual.id];
  if (estado !== 'aprobado' && segmento) await Promise.all(segmento.segmentos.map((s) => c.env.DATOS_KV.delete(`datos:1:${segmento.servicio}:${s}`)));
  return okAdmin(c, await obtener(db, actual.id));
});

/** Prueba en seco: lee todas las fuentes del servicio de esta fuente, aprobadas o no, sin guardar nada. */
rutaAdminFuentesServicio.post('/fuentes-servicio/:id/probar', async (c) => {
  const id = c.req.param('id');
  if (!patronIdFuenteServicio.test(id) || !(await obtener(c.env.REGISTRO_D1, id))) return errorAdmin(c, 404, 'NO_ENCONTRADO', 'No existe esa fuente.');
  const espera = await enfriamiento(c, 'fuente-servicio.probar', id, ENFRIAMIENTO_PROBAR_S);
  if (espera) return espera;
  await sentenciaAuditoria(c.env.REGISTRO_D1, { actor: c.var.actor, tipo: 'fuente-servicio.probar', objeto: id, fecha: c.var.deps.reloj.ahora() }).run();
  return delegarEnRecolector(c, 'probar-fuente-servicio', { fuenteId: id });
});

/** Recopila y publica ahora el colector de un servicio (solo con fuentes aprobadas). */
rutaAdminFuentesServicio.post('/colectores/:servicio/ejecutar', async (c) => {
  const servicio = c.req.param('servicio');
  if (!patronIdServicio.test(servicio)) return errorAdmin(c, 404, 'NO_ENCONTRADO', 'No existe ese servicio.');
  const cuerpo = await leerCuerpo(c, z.object({ forzar: z.boolean().optional() }));
  if ('respuesta' in cuerpo) return cuerpo.respuesta;
  if (!(cuerpo.datos.forzar && c.env.MODO === 'local')) {
    const espera = await enfriamiento(c, 'colector.ejecutar', servicio, ENFRIAMIENTO_EJECUTAR_S);
    if (espera) return espera;
  }
  await sentenciaAuditoria(c.env.REGISTRO_D1, { actor: c.var.actor, tipo: 'colector.ejecutar', objeto: servicio, fecha: c.var.deps.reloj.ahora() }).run();
  return delegarEnRecolector(c, 'recopilar-servicio', { servicio });
});
