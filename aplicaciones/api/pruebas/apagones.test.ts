import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';
import { esquemaDatosApagones, esquemaRespuestaExito, type InstantaneaApagones } from '@maninhood/contratos';
import { ORIGEN_PORTAL, SECRETO_ADMIN_PRUEBAS, activarServicio, appCon, crearAplicacion, pedir } from './ayudantes.js';

const app = appCon();
const admin = (ruta: string, cuerpo: unknown) =>
  pedir(`/admin/v1${ruta}`, {
    metodo: 'POST',
    aplicacion: app,
    origen: ORIGEN_PORTAL,
    cabeceras: { Authorization: `Bearer ${SECRETO_ADMIN_PRUEBAS}`, 'Content-Type': 'application/json' },
    cuerpo: JSON.stringify(cuerpo),
  });

let clave = '';
beforeAll(async () => {
  ({ clave } = await crearAplicacion({ limiteDiario: 5000, limiteMinuto: 1000, servicios: ['apagones'] }));
});

/** Instantánea de PRUEBA (sintética, no es una lectura de la fuente) actualizada hace `haceHoras`. */
function instantanea(haceHoras: number): InstantaneaApagones {
  const actualizada = new Date(Date.now() - haceHoras * 3_600_000);
  const hoy = actualizada.toISOString().slice(0, 10);
  return {
    version: 1,
    servicio: 'apagones',
    segmento: 'nacional',
    versionDatos: 'apagones-prueba',
    fechaActualizacion: actualizada.toISOString(),
    fechaCaducidad: new Date(actualizada.getTime() + 12 * 3_600_000).toISOString(),
    fechaLimite: new Date(actualizada.getTime() + 36 * 3_600_000).toISOString(),
    esFixture: false,
    fuentes: [{ nombre: 'CiberCuba · Observatorio de Apagones (portada)', enlace: 'https://www.cibercuba.com/apagones/', atribucion: 'CiberCuba' }],
    datos: {
      parte: { fecha: '2026-12-19', disponibilidadMw: 1045, demandaMw: 2750, deficitMw: 1705, afectacionPrevistaMw: 1735, ultimaMedicion: null, cierreAnterior: { fecha: '2026-12-18', afectacionMaximaMw: 1640 } },
      red: { estado: 'interconectado' },
      centrales: [{ central: 'Máximo Gómez', unidad: 5, estado: 'desconectada' }],
      incidencias: [
        { momento: `${hoy}T03:57:00-04:00`, tipo: 'Servicio eléctrico restablecido', programada: false, lugar: 'Circuito Y-287', causa: null, fuente: 'Empresa Eléctrica Camagüey' },
        { momento: '2026-12-20T22:10:00-04:00', tipo: 'Reporte local de apagón', programada: false, lugar: 'Circuito 2250', causa: 'déficit de generación', fuente: 'Empresa Eléctrica Camagüey' },
      ],
    },
  };
}
const guardar = (i: InstantaneaApagones) => env.DATOS_KV.put('datos:1:apagones:nacional', JSON.stringify(i));

describe('/v1/apagones', () => {
  it('nace en pruebas: no existe para el público (404)', async () => {
    await guardar(instantanea(1));
    expect((await pedir('/v1/apagones', { clave })).status).toBe(404);
  });

  it('publicado: cada respuesta lleva el crédito «CiberCuba» y el enlace a su página de apagones', async () => {
    await activarServicio('apagones');
    const r = await pedir('/v1/apagones', { clave });
    expect(r.status).toBe(200);
    const cuerpo = esquemaRespuestaExito(esquemaDatosApagones).parse(await r.json());
    expect(cuerpo.metadatos.fuentes).toEqual([{ nombre: 'CiberCuba · Observatorio de Apagones (portada)', enlace: 'https://www.cibercuba.com/apagones/', atribucion: 'CiberCuba' }]);
    expect(cuerpo.metadatos.advertencias?.join(' ')).toContain('CiberCuba: https://www.cibercuba.com/apagones/');
    expect(cuerpo.datos[0]).toMatchObject({ parte: { fecha: '2026-12-19', afectacionPrevistaMw: 1735 }, red: { estado: 'interconectado' } });
    expect(cuerpo.datos[0]?.incidencias).toHaveLength(2);
  });

  it('campos devuelve solo los bloques pedidos y el crédito sigue en los metadatos', async () => {
    const r = await (await pedir('/v1/apagones?campos=red', { clave })).json<{ datos: Record<string, unknown>[]; metadatos: { fuentes: { atribucion: string }[] } }>();
    expect(Object.keys(r.datos[0] ?? {})).toEqual(['red']);
    expect(r.metadatos.fuentes[0]?.atribucion).toBe('CiberCuba');
  });

  it('fecha filtra incidencias y parte por día de Cuba, avisando si el parte es de otro día', async () => {
    const r = await (await pedir('/v1/apagones?fecha=2026-12-20', { clave })).json<{ datos: { parte: unknown; incidencias: { lugar: string }[]; red: unknown }[]; metadatos: { advertencias: string[] } }>();
    expect(r.datos[0]?.incidencias.map((i) => i.lugar)).toEqual(['Circuito 2250']);
    expect(r.datos[0]?.parte).toBeNull();
    expect(r.datos[0]?.red).toEqual({ estado: 'interconectado' });
    expect(r.metadatos.advertencias.join(' ')).toContain('El parte disponible es del 2026-12-19');
    const delParte = await (await pedir('/v1/apagones?fecha=2026-12-19', { clave })).json<{ datos: { parte: { fecha: string }; incidencias: unknown[] }[] }>();
    expect(delParte.datos[0]?.parte.fecha).toBe('2026-12-19');
    expect(delParte.datos[0]?.incidencias).toEqual([]);
  });

  it.each([
    ['/v1/apagones?fecha=2026-02-30', 422, 'FECHA_NO_ADMITIDA'],
    ['/v1/apagones?fecha=ayer', 400, 'PARAMETRO_NO_VALIDO'],
    ['/v1/apagones?provincia=la-habana', 400, 'PARAMETRO_NO_VALIDO'],
    ['/v1/apagones?campos=prosa', 400, 'PARAMETRO_NO_VALIDO'],
  ])('%s → %i %s', async (ruta, estado, codigo) => {
    const r = await pedir(ruta, { clave });
    expect(r.status).toBe(estado);
    expect(await r.json()).toMatchObject({ error: { codigo } });
  });

  it('la cuota se cuenta antes de leer KV (1 unidad), también cuando no hay datos', async () => {
    const restante = async () => Number((await pedir('/v1/apagones', { clave })).headers.get('X-Cuota-Restante'));
    const antes = await restante();
    await env.DATOS_KV.delete('datos:1:apagones:nacional');
    const sinDatos = await pedir('/v1/apagones', { clave });
    expect(sinDatos.status).toBe(503);
    expect(await sinDatos.json()).toMatchObject({ error: { codigo: 'DATOS_NO_DISPONIBLES' } });
    expect(Number(sinDatos.headers.get('X-Cuota-Restante'))).toBe(antes - 1);
    await guardar(instantanea(1));
  });

  it('frescura: desactualizado pasada su vigencia; no disponible (503) pasado el límite', async () => {
    await guardar(instantanea(14));
    const viejo = await (await pedir('/v1/apagones', { clave })).json<{ metadatos: { desactualizado: boolean } }>();
    expect(viejo.metadatos.desactualizado).toBe(true);
    await guardar(instantanea(40));
    expect((await pedir('/v1/apagones', { clave })).status).toBe(503);
    await guardar(instantanea(1));
  });

  it('una instantánea corrupta no se sirve', async () => {
    await env.DATOS_KV.put('datos:1:apagones:nacional', JSON.stringify({ version: 1, servicio: 'apagones' }));
    expect((await pedir('/v1/apagones', { clave })).status).toBe(503);
    await guardar(instantanea(1));
  });
});

describe('retirada inmediata de /v1/apagones', () => {
  it('pausar el servicio desde /admin responde 503 al instante; reanudarlo lo devuelve', async () => {
    await activarServicio('apagones', 'publicado');
    expect((await pedir('/v1/apagones', { clave })).status).toBe(200);
    const pausa = await admin('/servicios/apagones/ciclo', { destino: 'pausado' });
    expect(pausa.status).toBe(200);
    const r = await pedir('/v1/apagones', { clave });
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ error: { codigo: 'SERVICIO_SUSPENDIDO' } });
    expect((await admin('/servicios/apagones/ciclo', { destino: 'publicado' })).status).toBe(200);
    expect((await pedir('/v1/apagones', { clave })).status).toBe(200);
  });

  it('pausar o rechazar la fuente desde /admin queda auditado y detiene la recolección (el ejecutor solo lee fuentes aprobadas)', async () => {
    for (const estado of ['pausado', 'rechazado']) {
      const r = await admin('/fuentes-servicio/cibercuba-apagones/estado', { estado, motivo: 'CiberCuba lo pidió' });
      expect(r.status).toBe(200);
      expect(await r.json()).toMatchObject({ datos: { id: 'cibercuba-apagones', estado } });
    }
    const eventos = await env.REGISTRO_D1.prepare("SELECT detalles_sanitizados FROM eventos_auditoria WHERE objeto_id = 'cibercuba-apagones' AND tipo = 'fuente-servicio.estado' AND actor_id <> 'migracion' ORDER BY fecha").all<{ detalles_sanitizados: string }>();
    expect(eventos.results.map((e) => JSON.parse(e.detalles_sanitizados).hasta)).toEqual(['pausado', 'rechazado']);
    await env.REGISTRO_D1.exec("UPDATE fuentes_servicio SET estado = 'aprobado' WHERE id = 'cibercuba-apagones'");
  });
});
