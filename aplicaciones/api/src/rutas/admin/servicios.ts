import { Hono } from 'hono';
import { z } from 'zod';
import {
  ciclosServicio,
  contratosServicio,
  esquemaDatosFicha,
  filtrosDelContrato,
  motivoRechazoTransicion,
  patronIdServicio,
  transicionesCiclo,
  type DatosFicha,
  type FichaServicio,
} from '@maninhood/contratos';
import { sentenciaAuditoria } from '../../admin/auditoria.js';
import { errorAdmin, leerCuerpo, okAdmin } from '../../admin/respuestas.js';
import { listarFichas, obtenerFicha, sentenciaActualizarFicha, sentenciaCambiarCiclo, sentenciasCrearFicha } from '../../motor/fichas-d1.js';
import { regenerarManifiesto } from '../../motor/manifiesto.js';
import type { Entorno } from '../../tipos.js';

/** Fichas de servicio: alta, edición, ciclo de vida (publicar, pausar, reanudar). */
export const rutaAdminServicios = new Hono<Entorno>();

/** Los filtros solo se validan contra el contrato cuando este ya está implementado. */
function motivoFiltros(d: DatosFicha): string | null {
  if (!contratosServicio[d.contrato]) return null;
  const disponibles = new Set(filtrosDelContrato(d.contrato));
  const ajeno = d.filtros.find((f) => !disponibles.has(f));
  return ajeno ? `El contrato «${d.contrato}» no admite el filtro «${ajeno}».` : null;
}

const conContexto = (f: FichaServicio) => ({
  ...f,
  contratoRegistrado: Boolean(contratosServicio[f.contrato]),
  filtrosDisponibles: filtrosDelContrato(f.contrato),
  transiciones: transicionesCiclo[f.ciclo],
});

async function fuentesAprobadas(db: D1Database): Promise<number> {
  const fila = await db.prepare("SELECT COUNT(*) AS total FROM fuentes_noticias WHERE estado = 'aprobado'").first<{ total: number }>();
  return fila?.total ?? 0;
}

rutaAdminServicios.get('/', async (c) => okAdmin(c, (await listarFichas(c.env.REGISTRO_D1)).map(conContexto)));

rutaAdminServicios.get('/:id', async (c) => {
  const ficha = await obtenerFicha(c.env.REGISTRO_D1, c.req.param('id'));
  return ficha ? okAdmin(c, conContexto(ficha)) : errorAdmin(c, 404, 'NO_ENCONTRADO', 'No existe esa ficha.');
});

const esquemaAlta = z.object({ id: z.string().regex(patronIdServicio), datos: esquemaDatosFicha });

rutaAdminServicios.post('/', async (c) => {
  const cuerpo = await leerCuerpo(c, esquemaAlta);
  if ('respuesta' in cuerpo) return cuerpo.respuesta;
  const { id, datos } = cuerpo.datos;
  const motivo = motivoFiltros(datos);
  if (motivo) return errorAdmin(c, 422, 'FILTRO_NO_ADMITIDO', motivo);
  const db = c.env.REGISTRO_D1;
  if (await obtenerFicha(db, id)) return errorAdmin(c, 409, 'YA_EXISTE', 'Ya existe un servicio con ese identificador.');
  const ahora = c.var.deps.reloj.ahora();
  await db.batch([
    ...sentenciasCrearFicha(db, id, datos, ahora.toISOString()),
    sentenciaAuditoria(db, { actor: c.var.actor, tipo: 'servicio.crear', objeto: id, detalles: { contrato: datos.contrato }, fecha: ahora }),
  ]);
  await regenerarManifiesto(db, c.env.DATOS_KV, ahora);
  return okAdmin(c, conContexto((await obtenerFicha(db, id)) as FichaServicio), 201);
});

rutaAdminServicios.put('/:id', async (c) => {
  const db = c.env.REGISTRO_D1;
  const actual = await obtenerFicha(db, c.req.param('id'));
  if (!actual) return errorAdmin(c, 404, 'NO_ENCONTRADO', 'No existe esa ficha.');
  const cuerpo = await leerCuerpo(c, esquemaDatosFicha);
  if ('respuesta' in cuerpo) return cuerpo.respuesta;
  const datos = cuerpo.datos;
  const motivo = motivoFiltros(datos);
  if (motivo) return errorAdmin(c, 422, 'FILTRO_NO_ADMITIDO', motivo);
  // Una ficha publicada debe seguir cumpliendo las condiciones de publicación.
  if (actual.ciclo === 'publicado') {
    const rechazo = motivoRechazoTransicion({ ...datos, ciclo: 'en_pruebas' }, 'publicado', {
      contratoRegistrado: Boolean(contratosServicio[datos.contrato]),
      fuentesAprobadas: await fuentesAprobadas(db),
    });
    if (rechazo) return errorAdmin(c, 409, 'NO_PUBLICABLE', `Con estos cambios el servicio no podría seguir publicado: ${rechazo}`);
  }
  const ahora = c.var.deps.reloj.ahora();
  const cambiados = (Object.keys(datos) as (keyof DatosFicha)[]).filter((k) => JSON.stringify(datos[k]) !== JSON.stringify(actual[k]));
  await db.batch([
    sentenciaActualizarFicha(db, actual.id, datos, ahora.toISOString()),
    sentenciaAuditoria(db, { actor: c.var.actor, tipo: 'servicio.editar', objeto: actual.id, detalles: { campos: cambiados }, fecha: ahora }),
  ]);
  await regenerarManifiesto(db, c.env.DATOS_KV, ahora);
  return okAdmin(c, conContexto((await obtenerFicha(db, actual.id)) as FichaServicio));
});

rutaAdminServicios.post('/:id/ciclo', async (c) => {
  const db = c.env.REGISTRO_D1;
  const actual = await obtenerFicha(db, c.req.param('id'));
  if (!actual) return errorAdmin(c, 404, 'NO_ENCONTRADO', 'No existe esa ficha.');
  const cuerpo = await leerCuerpo(c, z.object({ destino: z.enum(ciclosServicio) }));
  if ('respuesta' in cuerpo) return cuerpo.respuesta;
  const { destino } = cuerpo.datos;
  const rechazo = motivoRechazoTransicion(actual, destino, {
    contratoRegistrado: Boolean(contratosServicio[actual.contrato]),
    fuentesAprobadas: actual.origen === 'recopilacion' ? await fuentesAprobadas(db) : 0,
  });
  if (rechazo) return errorAdmin(c, 409, 'TRANSICION_NO_PERMITIDA', rechazo);
  const ahora = c.var.deps.reloj.ahora();
  const [cambio] = await db.batch([
    sentenciaCambiarCiclo(db, actual.id, actual.ciclo, destino, ahora.toISOString()),
    sentenciaAuditoria(db, { actor: c.var.actor, tipo: 'servicio.ciclo', objeto: actual.id, detalles: { desde: actual.ciclo, hasta: destino }, fecha: ahora }),
  ]);
  if (cambio?.meta.changes !== 1) return errorAdmin(c, 409, 'CONFLICTO', 'La ficha cambió mientras tanto; recarga e inténtalo de nuevo.');
  await regenerarManifiesto(db, c.env.DATOS_KV, ahora);
  return okAdmin(c, conContexto((await obtenerFicha(db, actual.id)) as FichaServicio));
});
