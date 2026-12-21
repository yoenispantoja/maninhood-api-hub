import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';
import { esquemaDatosTiempo, esquemaRespuestaExito, type InstantaneaTiempo } from '@maninhood/contratos';
import { ORIGEN_PORTAL, SECRETO_ADMIN_PRUEBAS, appCon, crearAplicacion, pedir, recolectorFalso } from './ayudantes.js';
import { activarServicio } from './ayudantes.js';

const app = appCon();
const admin = (ruta: string, opciones: { metodo?: string; cuerpo?: unknown; aplicacion?: { fetch: typeof app.fetch } } = {}) =>
  pedir(`/admin/v1${ruta}`, {
    metodo: opciones.metodo ?? 'GET',
    aplicacion: opciones.aplicacion ?? app,
    origen: ORIGEN_PORTAL,
    cabeceras: { Authorization: `Bearer ${SECRETO_ADMIN_PRUEBAS}`, ...(opciones.cuerpo !== undefined && { 'Content-Type': 'application/json' }) },
    ...(opciones.cuerpo !== undefined && { cuerpo: JSON.stringify(opciones.cuerpo) }),
  });

let clave = '';
beforeAll(async () => {
  ({ clave } = await crearAplicacion({ limiteDiario: 5000, limiteMinuto: 1000, servicios: ['tiempo'] }));
});

/** Instantánea de tiempo de PRUEBA (sintética) con el modelo actualizado `hace` horas. */
function instantaneaTiempo(haceHoras: number, ciudades = ['la-habana-cu', 'madrid-es']): InstantaneaTiempo {
  const actualizadoEn = new Date(Date.now() - haceHoras * 3_600_000).toISOString();
  const dia = (n: number) => ({
    desde: new Date(Date.now() + n * 24 * 3_600_000).toISOString(),
    hasta: new Date(Date.now() + (n + 1) * 24 * 3_600_000).toISOString(),
    minima: 19,
    maxima: 30,
    lluviaMm: 2.5,
    simbolo: 'lightrain',
    descripcion: 'Lluvia por momentos',
    horas: Array.from({ length: 24 }, () => ({ temperatura: 25.4, lluviaMm: 0.1, simbolo: 'lightrain' })),
  });
  return {
    version: 1,
    servicio: 'tiempo',
    segmento: 'ciudades',
    versionDatos: 'tiempo-prueba',
    fechaActualizacion: actualizadoEn,
    fechaCaducidad: new Date(Date.parse(actualizadoEn) + 6 * 3_600_000).toISOString(),
    fechaLimite: new Date(Date.parse(actualizadoEn) + 24 * 3_600_000).toISOString(),
    esFixture: true,
    fuentes: [{ nombre: 'Fixture', enlace: 'https://api.met.no/', atribucion: 'Datos de prueba' }],
    datos: { ciudades: ciudades.map((id) => ({ ciudadId: id as 'la-habana-cu', actualizadoEn, dias: [dia(0), dia(1)] })) },
  };
}
const guardar = (i: InstantaneaTiempo) => env.DATOS_KV.put('datos:1:tiempo:ciudades', JSON.stringify(i));

describe('/v1/tiempo', () => {
  it('en pruebas no existe para el público (404) y una fuente pendiente impide publicarlo como real', async () => {
    await guardar(instantaneaTiempo(1));
    expect((await pedir('/v1/tiempo', { clave })).status).toBe(404);
    // La migración 0021 la aprueba; se simula una ficha aún pendiente para comprobar el bloqueo.
    await env.REGISTRO_D1.exec("UPDATE fichas_servicio SET fuente_json = json_set(fuente_json, '$.estado', 'pendiente') WHERE id = 'tiempo'");
    const rechazo = await admin('/servicios/tiempo/ciclo', { metodo: 'POST', cuerpo: { destino: 'publicado' } });
    expect(rechazo.status).toBe(409);
    expect(await rechazo.json()).toMatchObject({ error: { mensaje: expect.stringContaining('Fuente externa sin aprobar') } });
    await env.REGISTRO_D1.exec("UPDATE fichas_servicio SET fuente_json = json_set(fuente_json, '$.estado', 'aprobado') WHERE id = 'tiempo'");
  });

  it('publicado: una ciudad, métricas por defecto, sin los 24 puntos salvo que se pidan', async () => {
    await activarServicio('tiempo');
    const r = await pedir('/v1/tiempo?ciudadId=la-habana-cu', { clave });
    expect(r.status).toBe(200);
    const cuerpo = esquemaRespuestaExito(esquemaDatosTiempo).parse(await r.json());
    expect(cuerpo.datos).toHaveLength(1);
    expect(cuerpo.datos[0]).toMatchObject({ ciudadId: 'la-habana-cu', dia: 1, minima: 19, maxima: 30, lluvia: 2.5, unidades: 'metricas', estado: 'fresco', descripcion: 'Lluvia por momentos' });
    expect(cuerpo.datos[0]).not.toHaveProperty('horas');
    expect(cuerpo.metadatos.advertencias).toContain('Datos de prueba (fixture), sin validez real.');
    const conHoras = await (await pedir('/v1/tiempo?ciudadId=la-habana-cu&campos=minima,horas', { clave })).json<{ datos: { horas: unknown[] }[] }>();
    expect(conHoras.datos[0]?.horas).toHaveLength(24);
  });

  it('dias=2 devuelve las dos ventanas; unidades=imperiales convierte localmente', async () => {
    const r = await (await pedir('/v1/tiempo?ciudadId=madrid-es&dias=2&unidades=imperiales', { clave })).json<{ datos: Record<string, unknown>[] }>();
    expect(r.datos.map((d) => d['dia'])).toEqual([1, 2]);
    expect(r.datos[0]).toMatchObject({ minima: 66, maxima: 86, lluvia: 0.1, unidades: 'imperiales' });
  });

  it('sin ciudadId devuelve todo el catálogo: las que faltan salen como no_disponible, con aviso', async () => {
    const cuerpo = await (await pedir('/v1/tiempo', { clave })).json<{ datos: { ciudadId: string; estado: string }[]; metadatos: { advertencias: string[] } }>();
    expect(cuerpo.datos).toHaveLength(22); // las 15 capitales provinciales, Nueva Gerona y la diáspora
    expect(cuerpo.datos.filter((d) => d.estado === 'fresco').map((d) => d.ciudadId)).toEqual(['la-habana-cu', 'madrid-es']);
    expect(cuerpo.datos.filter((d) => d.estado === 'no_disponible')).toHaveLength(20);
    expect(cuerpo.metadatos.advertencias.join(' ')).toContain('Miami');
  });

  it('frescura por ciudad: desactualizado a las 14 h; no_disponible a las 40 h (503 si todo caducó)', async () => {
    await guardar({ ...instantaneaTiempo(14), fechaLimite: new Date(Date.now() + 3_600_000).toISOString() });
    const viejo = await (await pedir('/v1/tiempo?ciudadId=la-habana-cu', { clave })).json<{ datos: { estado: string }[]; metadatos: { desactualizado: boolean } }>();
    expect(viejo.datos[0]?.estado).toBe('desactualizado');
    expect(viejo.metadatos.desactualizado).toBe(true);
    await guardar(instantaneaTiempo(40));
    expect(await (await pedir('/v1/tiempo', { clave })).json()).toMatchObject({ error: { codigo: 'DATOS_NO_DISPONIBLES' } });
    await guardar(instantaneaTiempo(1));
  });

  it.each([
    ['/v1/tiempo?ciudadId=atlantida', 422, 'CIUDAD_NO_ADMITIDA'],
    ['/v1/tiempo?dias=3', 400, 'PARAMETRO_NO_VALIDO'],
    ['/v1/tiempo?unidades=kelvin', 400, 'PARAMETRO_NO_VALIDO'],
    ['/v1/tiempo?lat=23.1', 400, 'PARAMETRO_NO_VALIDO'],
  ])('%s → %i %s', async (ruta, estado, codigo) => {
    const r = await pedir(ruta, { clave });
    expect(r.status).toBe(estado);
    expect(await r.json()).toMatchObject({ error: { codigo } });
  });

  it('una instantánea corrupta no se sirve', async () => {
    await env.DATOS_KV.put('datos:1:tiempo:ciudades', JSON.stringify({ version: 1, servicio: 'tiempo' }));
    expect((await pedir('/v1/tiempo', { clave })).status).toBe(503);
    await guardar(instantaneaTiempo(1));
  });
});

describe('/admin/v1: fuentes de servicio', () => {
  it('lista las fuentes sembradas: MET Norway ya aprobada (migración 0021)', async () => {
    const { datos } = await (await admin('/fuentes-servicio?servicio=tiempo')).json<{ datos: { id: string; estado: string; urlTerminos: string }[] }>();
    expect(datos.map((f) => [f.id, f.estado])).toEqual([['met-no-locationforecast', 'aprobado']]);
    expect(datos[0]?.urlTerminos).toMatch(/^https:\/\//);
  });

  it('aprobar es un paso (los términos ya vienen registrados); editar la URL la devuelve a pendiente', async () => {
    const aprobada = await (await admin('/fuentes-servicio/met-no-locationforecast/estado', { metodo: 'POST', cuerpo: { estado: 'aprobado' } })).json();
    expect(aprobada).toMatchObject({ datos: { estado: 'aprobado' } });
    const f = (await (await admin('/fuentes-servicio?servicio=tiempo')).json<{ datos: Record<string, unknown>[] }>()).datos[0] as Record<string, unknown>;
    const { id: _i, servicioId: _s, rol: _r, formato: _f, estado: _e, esEjemplo: _x, robots: _ro, robotsComprobadoEn: _rc, ultimaLecturaEn: _u, actualizadoEn: _a, ...editable } = f;
    const editada = await admin('/fuentes-servicio/met-no-locationforecast', { metodo: 'PUT', cuerpo: { ...editable, url: 'https://api.met.no/weatherapi/locationforecast/2.0/otra' } });
    expect(await editada.json()).toMatchObject({ datos: { estado: 'pendiente', robots: 'sin_comprobar' } });
    const peligrosa = await admin('/fuentes-servicio/met-no-locationforecast', { metodo: 'PUT', cuerpo: { ...editable, url: 'https://127.0.0.1/x' } });
    expect(peligrosa.status).toBe(422);
  });

  it('«probar» y «recopilar» delegan en el recolector, quedan auditados y tienen enfriamiento', async () => {
    await env.REGISTRO_D1.exec("DELETE FROM eventos_auditoria WHERE tipo IN ('fuente-servicio.probar', 'colector.ejecutar')");
    const { cliente, llamadas } = recolectorFalso({ exito: true, datos: { resultado: 'sin_cambios' } });
    const a = appCon({ recolector: cliente });
    expect((await admin('/fuentes-servicio/met-no-locationforecast/probar', { metodo: 'POST', aplicacion: a })).status).toBe(200);
    expect((await admin('/fuentes-servicio/met-no-locationforecast/probar', { metodo: 'POST', aplicacion: a })).status).toBe(429);
    expect((await admin('/colectores/tiempo/ejecutar', { metodo: 'POST', cuerpo: {}, aplicacion: a })).status).toBe(200);
    expect((await admin('/colectores/tiempo/ejecutar', { metodo: 'POST', cuerpo: {}, aplicacion: a })).status).toBe(429);
    expect((await admin('/colectores/tiempo/ejecutar', { metodo: 'POST', cuerpo: { forzar: true }, aplicacion: a })).status).toBe(200);
    expect(llamadas.map((l) => [l.accion, l.cuerpo])).toEqual([
      ['probar-fuente-servicio', { fuenteId: 'met-no-locationforecast' }],
      ['recopilar-servicio', { servicio: 'tiempo' }],
      ['recopilar-servicio', { servicio: 'tiempo' }],
    ]);
    expect((await admin('/fuentes-servicio/no-existe/probar', { metodo: 'POST', aplicacion: a })).status).toBe(404);
  });

  it('requiere el token de administración', async () => {
    const r = await pedir('/admin/v1/fuentes-servicio', { cabeceras: {}, origen: ORIGEN_PORTAL, aplicacion: app });
    expect(r.status).toBe(401);
  });
});
