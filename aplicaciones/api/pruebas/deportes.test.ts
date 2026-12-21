import { env } from 'cloudflare:workers';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { esquemaDatosDeportes, esquemaInstantaneaDeportes, esquemaRespuestaExito, type IngestaDeportes } from '@maninhood/contratos';
import { MAXIMO_ESCRITURAS_DEPORTES_DIA } from '../src/rutas/ingesta.js';
import { ORIGEN_PORTAL, SECRETO_ADMIN_PRUEBAS, activarServicio, appCon, crearAplicacion, pedir } from './ayudantes.js';

// Todos los datos de este archivo son SINTÉTICOS (equipos «Ejemplo»): existen solo para probar el contrato.
const SECRETO = 'secreto-ingesta-solo-para-pruebas-0123456789';
const app = appCon();
const ahora = () => new Date();
const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();

const encuentro = (id: string, resto: Record<string, unknown> = {}) => ({
  id,
  fase: 'clasificatoria',
  fechaHoraUtc: '2026-12-21T23:00:00Z',
  local: { codigo: 'EJA', nombre: 'Ejemplo A' },
  visitante: { codigo: 'EJB', nombre: 'Ejemplo B' },
  marcador: { local: null, visitante: null },
  estado: 'programado',
  detalle: null,
  estadio: null,
  ...resto,
}) as IngestaDeportes['encuentros'][number];

function envio(cambios: Record<string, unknown> = {}): IngestaDeportes {
  return {
    version: 1,
    generadoEn: ahora().toISOString(),
    competicion: 'snb',
    temporada: '2026',
    fuente: { nombre: 'ZonaDeStrike (datos de prueba)', enlace: 'https://fuente.example/' },
    coberturaParcial: false,
    encuentros: [
      encuentro('j1', { fechaHoraUtc: '2026-12-20T23:00:00Z', marcador: { local: 5, visitante: 3 }, estado: 'final', detalle: 'Final' }),
      encuentro('j2', { local: { codigo: 'EJC', nombre: 'Ejemplo C' }, visitante: { codigo: 'EJA', nombre: 'Ejemplo A' } }),
      encuentro('j3', { fechaHoraUtc: null, local: { codigo: 'EJD', nombre: 'Ejemplo D' } }),
    ],
    posiciones: [
      { grupo: null, equipo: { codigo: 'EJB', nombre: 'Ejemplo B' }, jg: 5, jp: 9, pe: null, gf: null, gc: null, orden: 2 },
      { grupo: null, equipo: { codigo: 'EJA', nombre: 'Ejemplo A' }, jg: 9, jp: 5, pe: null, gf: null, gc: null, orden: 1 },
    ],
    ...cambios,
  } as IngestaDeportes;
}

const enviar = (cuerpo: unknown, { secreto = SECRETO, texto }: { secreto?: string | null; texto?: string } = {}) =>
  pedir('/ingesta/deportes', {
    metodo: 'POST',
    aplicacion: app,
    cabeceras: { 'Content-Type': 'application/json', ...(secreto ? { Authorization: `Bearer ${secreto}` } : {}) },
    cuerpo: texto ?? JSON.stringify(cuerpo),
  });
const kv = (competicion = 'snb') => env.DATOS_KV.get(`datos:1:deportes:${competicion}`);
const admin = (ruta: string, cuerpo: unknown) =>
  pedir(`/admin/v1${ruta}`, { metodo: 'POST', aplicacion: app, origen: ORIGEN_PORTAL, cabeceras: { Authorization: `Bearer ${SECRETO_ADMIN_PRUEBAS}`, 'Content-Type': 'application/json' }, cuerpo: JSON.stringify(cuerpo) });

beforeEach(async () => {
  await env.DATOS_KV.delete('datos:1:deportes:snb');
  await env.DATOS_KV.delete('datos:1:deportes:copa-mundial-2026');
  await env.REGISTRO_D1.exec("DELETE FROM ejecuciones WHERE servicio_id = 'deportes'; DELETE FROM eventos_auditoria WHERE tipo = 'ingesta.deportes'; UPDATE fuentes_servicio SET estado = 'aprobado' WHERE id = 'zonadestrike-deportes'");
});

describe('POST /ingesta/deportes: autenticación y forma', () => {
  it('sin secreto o con otro (incluido el de administración) → 401 y no se escribe nada', async () => {
    expect((await enviar(envio(), { secreto: null })).status).toBe(401);
    expect((await enviar(envio(), { secreto: 'otro-secreto-cualquiera-0123456789012345678901' })).status).toBe(401);
    expect((await enviar(envio(), { secreto: SECRETO_ADMIN_PRUEBAS })).status).toBe(401);
    expect(await kv()).toBeNull();
  });

  it('cuerpo excesivo → 413, JSON roto → 400', async () => {
    expect((await enviar(null, { texto: `{"x":"${'a'.repeat(300_000)}"}` })).status).toBe(413);
    expect((await enviar(null, { texto: '{no es json' })).status).toBe(400);
  });

  it.each([
    ['marcador 0-0 en un encuentro sin jugar', (e: IngestaDeportes) => ({ ...e, encuentros: [encuentro('x', { marcador: { local: 0, visitante: 0 } })] })],
    ['medio marcador', (e: IngestaDeportes) => ({ ...e, encuentros: [encuentro('x', { estado: 'en_juego', marcador: { local: 2, visitante: null } })] })],
    ['final sin marcador', (e: IngestaDeportes) => ({ ...e, encuentros: [encuentro('x', { estado: 'final' })] })],
    ['marcador fuera de 0–99', (e: IngestaDeportes) => ({ ...e, encuentros: [encuentro('x', { estado: 'final', marcador: { local: 100, visitante: 1 } })] })],
    ['competición desconocida', (e: IngestaDeportes) => ({ ...e, competicion: 'liga-inventada' })],
    ['campo desconocido', (e: IngestaDeportes) => ({ ...e, extra: 1 })],
    ['ids repetidos', (e: IngestaDeportes) => ({ ...e, encuentros: [encuentro('x'), encuentro('x')] })],
    ['enlace de fuente no https', (e: IngestaDeportes) => ({ ...e, fuente: { nombre: 'Z', enlace: 'http://fuente.example/' } })],
  ])('rechaza con 422 y sin escribir: %s', async (_nombre, torcer) => {
    const r = await enviar(torcer(envio()));
    expect(r.status).toBe(422);
    expect(JSON.stringify(await r.json())).not.toContain('liga-inventada');
    expect(await kv()).toBeNull();
  });
});

describe('POST /ingesta/deportes: publicación, idempotencia y repetición', () => {
  it('publica una escritura con crédito, audita y no deja secretos en la auditoría', async () => {
    const r = await enviar(envio());
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ exito: true, datos: { resultado: 'publicada', escrituras: 1 } });
    const guardada = esquemaInstantaneaDeportes.parse(JSON.parse((await kv()) as string));
    expect(guardada.datos.deporte).toBe('beisbol');
    expect(guardada.datos.encuentros.map((e) => e.id)).toEqual(['j1', 'j2', 'j3']);
    expect(guardada.fuentes[0]?.enlace).toBe('https://fuente.example/');
    const { results } = await env.REGISTRO_D1.prepare("SELECT actor_id, objeto_id, detalles_sanitizados FROM eventos_auditoria WHERE tipo = 'ingesta.deportes'").all<{ actor_id: string; objeto_id: string; detalles_sanitizados: string }>();
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ actor_id: 'zonadestrike', objeto_id: 'snb' });
    expect(results[0]?.detalles_sanitizados).not.toContain(SECRETO);
  });

  it('idempotente: el mismo contenido no vuelve a escribir (aunque cambie generadoEn dentro de la vigencia)', async () => {
    await enviar(envio({ generadoEn: hace(1) }));
    const antes = await kv();
    const repetido = await enviar(envio({ generadoEn: ahora().toISOString() }));
    expect(await repetido.json()).toMatchObject({ datos: { resultado: 'sin_cambios', escrituras: 0 } });
    expect(await kv()).toBe(antes);
    const { n } = (await env.REGISTRO_D1.prepare("SELECT SUM(escritura) AS n FROM ejecuciones WHERE servicio_id = 'deportes'").first<{ n: number }>()) ?? { n: 0 };
    expect(n).toBe(1);
  });

  it('si el contenido no cambia pero la instantánea ya consumió 3/4 de su vigencia, se renueva', async () => {
    await enviar(envio({ generadoEn: hace(2.5) }));
    const r = await enviar(envio({ generadoEn: ahora().toISOString() }));
    expect(await r.json()).toMatchObject({ datos: { resultado: 'publicada', escrituras: 1 } });
  });

  it('un cambio de marcador se publica; un envío anterior a lo publicado → 409 (repetición)', async () => {
    await enviar(envio({ generadoEn: hace(1) }));
    const cambiado = envio();
    cambiado.encuentros = [encuentro('j2', { estado: 'en_juego', marcador: { local: 1, visitante: 0 }, detalle: '3er Ing.' })];
    expect(await (await enviar(cambiado)).json()).toMatchObject({ datos: { resultado: 'publicada' } });
    const viejo = envio({ generadoEn: hace(5) });
    viejo.encuentros = [encuentro('j2', { estado: 'en_juego', marcador: { local: 0, visitante: 0 } })];
    expect((await enviar(viejo)).status).toBe(409);
    expect(esquemaInstantaneaDeportes.parse(JSON.parse((await kv()) as string)).datos.encuentros[0]?.marcador).toEqual({ local: 1, visitante: 0 });
  });

  it('generadoEn del futuro o de hace más de 26 h → 422', async () => {
    expect((await enviar(envio({ generadoEn: new Date(Date.now() + 3_600_000).toISOString() }))).status).toBe(422);
    expect((await enviar(envio({ generadoEn: hace(27) }))).status).toBe(422);
    expect(await kv()).toBeNull();
  });

  it('con la fuente pausada se rechaza el envío (retirada inmediata)', async () => {
    await env.REGISTRO_D1.exec("UPDATE fuentes_servicio SET estado = 'pausado' WHERE id = 'zonadestrike-deportes'");
    expect((await enviar(envio())).status).toBe(409);
    expect(await kv()).toBeNull();
  });

  it('presupuesto: agotadas las escrituras diarias de deportes → 429 y se conserva lo publicado', async () => {
    await enviar(envio({ generadoEn: hace(1) }));
    const hoy = ahora().toISOString();
    const relleno = Array.from({ length: MAXIMO_ESCRITURAS_DEPORTES_DIA }, () => env.REGISTRO_D1.prepare("INSERT INTO ejecuciones (id, servicio_id, inicio, fin, resultado, llamadas, escritura) VALUES (?, 'deportes', ?, ?, 'publicada', 0, 1)").bind(crypto.randomUUID(), hoy, hoy));
    await env.REGISTRO_D1.batch(relleno);
    const antes = await kv();
    const cambiado = envio();
    cambiado.encuentros = [encuentro('j9')];
    const r = await enviar(cambiado);
    expect(r.status).toBe(429);
    expect(r.headers.get('Retry-After')).toBe('3600');
    expect(await kv()).toBe(antes);
  });
});

describe('/v1/deportes', () => {
  let clave = '';
  beforeAll(async () => {
    ({ clave } = await crearAplicacion({ limiteDiario: 5000, limiteMinuto: 1000, servicios: ['deportes'] }));
  });

  it('nace en pruebas: 404 para el público aunque haya datos', async () => {
    await enviar(envio());
    expect((await pedir('/v1/deportes', { clave })).status).toBe(404);
  });

  describe('publicado', () => {
    beforeAll(() => activarServicio('deportes'));
    beforeEach(async () => void (await enviar(envio())));

    it('devuelve los encuentros en orden cronológico con marcador null cuando no hay (nunca 0-0), crédito y cobertura', async () => {
      const r = await pedir('/v1/deportes', { clave });
      expect(r.status).toBe(200);
      const cuerpo = esquemaRespuestaExito(esquemaDatosDeportes).parse(await r.json());
      expect(cuerpo.datos.map((e) => e.id)).toEqual(['j1', 'j2', 'j3']); // j3 sin hora, al final
      expect(cuerpo.datos[1]).toMatchObject({ competicion: 'snb', deporte: 'beisbol', estado: 'programado', marcador: { local: null, visitante: null } });
      expect(cuerpo.datos[0]?.marcador).toEqual({ local: 5, visitante: 3 });
      expect(cuerpo.metadatos.fuentes[0]?.enlace).toBe('https://fuente.example/');
      expect(cuerpo.metadatos.advertencias?.join(' ')).toContain('copa-mundial-2026: sin datos disponibles');
      expect(cuerpo.metadatos.paginacion).toMatchObject({ pagina: 1, cantidad: 20, hayMas: false });
    });

    it('filtra por estado, equipo (local o visitante) y fecha (día de Cuba)', async () => {
      const ids = async (q: string) => (await (await pedir(`/v1/deportes?${q}`, { clave })).json<{ datos: { id: string }[] }>()).datos.map((e) => e.id);
      expect(await ids('estado=final')).toEqual(['j1']);
      expect(await ids('equipo=EJA')).toEqual(['j1', 'j2']);
      expect(await ids('equipo=eja&estado=programado')).toEqual(['j2']);
      expect(await ids('fecha=2026-12-20')).toEqual(['j1']); // 23:00Z = 19:00 en Cuba
      expect(await ids('fecha=2026-12-25')).toEqual([]);
    });

    it('errores: competición desconocida 400, fecha imposible 400, competición sin datos 503, parámetro desconocido 400', async () => {
      expect((await pedir('/v1/deportes?competicion=liga-x', { clave })).status).toBe(400);
      expect((await pedir('/v1/deportes?fecha=2026-02-31', { clave })).status).toBe(400);
      expect((await pedir('/v1/deportes?competicion=copa-mundial-2026', { clave })).status).toBe(503);
      expect((await pedir('/v1/deportes?liga=1', { clave })).status).toBe(400);
    });

    it('paginación y campos', async () => {
      const r = await (await pedir('/v1/deportes?cantidad=2&campos=local', { clave })).json<{ datos: Record<string, unknown>[]; metadatos: { paginacion: { hayMas: boolean } } }>();
      expect(r.datos).toHaveLength(2);
      expect(Object.keys(r.datos[0] ?? {}).sort()).toEqual(['estado', 'id', 'local']);
      expect(r.metadatos.paginacion.hayMas).toBe(true);
    });

    it('desactualizado a las 4 h (aviso con la fecha) y no servible pasadas 26 h', async () => {
      await env.DATOS_KV.delete('datos:1:deportes:snb');
      await enviar(envio({ generadoEn: hace(4) }));
      const viejo = await (await pedir('/v1/deportes', { clave })).json<{ metadatos: { desactualizado: boolean; advertencias: string[] } }>();
      expect(viejo.metadatos.desactualizado).toBe(true);
      expect(viejo.metadatos.advertencias.join(' ')).toContain('snb: datos desactualizados');
      const previa = JSON.parse((await kv()) as string);
      await env.DATOS_KV.put('datos:1:deportes:snb', JSON.stringify({ ...previa, fechaLimite: hace(1) }));
      expect((await pedir('/v1/deportes', { clave })).status).toBe(503);
    });

    it('posiciones: ordenadas con puesto; puntos solo en fútbol; competición obligatoria', async () => {
      const r = await (await pedir('/v1/deportes/posiciones?competicion=snb', { clave })).json<{ datos: { puesto: number; equipo: { codigo: string }; jugados: number; puntos: number | null }[] }>();
      expect(r.datos.map((p) => [p.puesto, p.equipo.codigo, p.jugados, p.puntos])).toEqual([[1, 'EJA', 14, null], [2, 'EJB', 14, null]]);
      expect((await pedir('/v1/deportes/posiciones', { clave })).status).toBe(400);

      const futbol = envio({ competicion: 'copa-mundial-2026', temporada: '2026' });
      futbol.posiciones = [{ grupo: 'A', equipo: { codigo: 'EJA', nombre: 'Ejemplo A' }, jg: 2, jp: 0, pe: 1, gf: 5, gc: 1, orden: 1 }];
      futbol.encuentros = [];
      await enviar(futbol);
      const f = await (await pedir('/v1/deportes/posiciones?competicion=copa-mundial-2026&grupo=A', { clave })).json<{ datos: { puntos: number; empatados: number }[] }>();
      expect(f.datos[0]).toMatchObject({ puntos: 7, empatados: 1 });
    });

    it('rechazar la fuente en /admin borra las instantáneas: deja de servirse al instante', async () => {
      expect((await pedir('/v1/deportes', { clave })).status).toBe(200);
      expect((await admin('/fuentes-servicio/zonadestrike-deportes/estado', { estado: 'rechazado', motivo: 'Retirada solicitada' })).status).toBe(200);
      expect((await pedir('/v1/deportes', { clave })).status).toBe(503);
      expect(await kv()).toBeNull();
    });
  });
});
