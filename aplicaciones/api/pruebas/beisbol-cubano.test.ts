import { createHmac } from 'node:crypto';
import { env } from 'cloudflare:workers';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { esquemaInstantaneaBeisbol, type DatosJugadores, type DatosPosiciones } from '@maninhood/contratos';
import { MAXIMO_ESCRITURAS_BEISBOL_DIA, firmarIngesta } from '../src/rutas/ingesta.js';
import { activarServicio, appCon, crearAplicacion, pedir } from './ayudantes.js';

// Todos los datos de este archivo son SINTÉTICOS (jugadores «Ejemplo»): existen solo para probar el contrato.
const SECRETO = 'secreto-ingesta-solo-para-pruebas-0123456789';
const app = appCon();
const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();

const fila = (equipo: string, jg: number, jp: number, extra: Record<string, unknown> = {}) => ({ equipo, jg, jp, jj: jg + jp, pro: Number((jg / (jg + jp)).toFixed(3)), ultimos10: { jg: 6, jp: 4 }, racha: 'G-1', dif: '-', ...extra });
const POSICIONES: DatosPosiciones = {
  edicion: 'SERIE DE PRUEBA',
  grupos: [
    { titulo: 'Grupo A', equipos: [fila('IND', 10, 2), fila('PRI', 7, 5, { dif: '3' })] },
    { titulo: 'Grupo B', equipos: [fila('VCL', 8, 4)] },
  ],
} as DatosPosiciones;

const bateador = (id: string, nombre: string, equipo: string | null, cb: number, ave: number | null, hr: number | null) => ({
  id,
  nombre,
  equipo,
  posicion: 'IF',
  estadisticas: { cb, vb: cb - 2, c: 1, h: 5, ave, obp: 0.4, dobles: 1, triples: 0, hr, tb: 8, slu: 0.4, ops: 0.8, bb: 2, bi: 3, so: 4, br: 0, cr: 0 },
});
const BATEO: DatosJugadores = {
  edicion: 'SERIE DE PRUEBA',
  grupo: 'bateo',
  jugadores: [
    bateador('ind-ejemplo-uno', 'Ejemplo Uno', 'IND', 40, 0.4, 5), // calificado (mínimo 2.7 × 12 = 32)
    bateador('ind-ejemplo-dos', 'Ejemplo Dos', 'IND', 40, 0.4, 5), // empate con el anterior
    bateador('pri-ejemplo-tres', 'Ejemplo Tres', 'PRI', 3, 1, 0), // promedio 1.000 con 3 CB: no califica
    bateador('vcl-ejemplo-cuatro', 'Ejemplo Cuatro', 'VCL', 36, 0.3, null), // sin jonrones publicados
    bateador('sin-ejemplo-cinco', 'Ejemplo Cinco', null, 50, 0.25, 2),
  ],
} as DatosJugadores;
const lanzador = (id: string, nombre: string, pcl: number | null, outs: number) => ({
  id,
  nombre,
  equipo: 'IND',
  posicion: 'P',
  estadisticas: { jl: 5, jg: 3, jp: 1, pro: 0.75, js: 0, outs, vb: 80, h: 20, ave: 0.21, cp: 8, cl: 7, pcl, whip: 1.1, so: 30, bb: 9, hr: 2, h9: 7, so9: 9, bb9: 3 },
});
const PITCHEO: DatosJugadores = {
  edicion: 'SERIE DE PRUEBA',
  grupo: 'pitcheo',
  jugadores: [lanzador('ind-lanzador-a', 'Lanzador A', 1.5, 40), lanzador('ind-lanzador-b', 'Lanzador B', 0.9, 20), lanzador('ind-lanzador-c', 'Lanzador C', null, 40)],
} as DatosJugadores;

const envio = (datos: unknown, generadoEn = hace(1)) => ({ version: 1, generadoEn, datos });
const enviar = async (parte: string, cuerpo: unknown, { secreto = SECRETO, fecha = String(Math.floor(Date.now() / 1000)), nonce = crypto.randomUUID().replaceAll('-', ''), texto }: { secreto?: string; fecha?: string; nonce?: string; texto?: string } = {}) => {
  const contenido = texto ?? JSON.stringify(cuerpo);
  return pedir(`/ingesta/beisbol-cubano/${parte}`, {
    metodo: 'POST',
    aplicacion: app,
    cabeceras: { 'Content-Type': 'application/json', 'X-Ingesta-Fecha': fecha, 'X-Ingesta-Nonce': nonce, 'X-Ingesta-Firma': await firmarIngesta(secreto, fecha, nonce, parte, contenido) },
    cuerpo: contenido,
  });
};
const kv = (parte: string) => env.DATOS_KV.get(`datos:1:beisbol-cubano:${parte}`);
const PARTES = ['posiciones', 'bateo', 'pitcheo', 'fildeo'];

beforeEach(async () => {
  for (const parte of PARTES) await env.DATOS_KV.delete(`datos:1:beisbol-cubano:${parte}`);
  await env.REGISTRO_D1.exec("DELETE FROM ejecuciones WHERE servicio_id = 'beisbol-cubano'; DELETE FROM eventos_auditoria WHERE tipo = 'ingesta.beisbol-cubano'; DELETE FROM ingesta_nonces; UPDATE fuentes_servicio SET estado = 'aprobado' WHERE id = 'zonadestrike-beisbol'");
});

describe('POST /ingesta/beisbol-cubano/{parte}: autenticación', () => {
  it('la firma coincide con la que calcula el script de ZonaDeStrike (node:crypto)', async () => {
    const esperada = createHmac('sha256', SECRETO).update('1700000000\nabc\nbateo\n{"a":1}').digest('hex');
    expect(await firmarIngesta(SECRETO, '1700000000', 'abc', 'bateo', '{"a":1}')).toBe(esperada);
  });

  it('firma ausente, errónea, con otro secreto o de otra parte → 401 y no se escribe nada', async () => {
    const cuerpo = envio(POSICIONES);
    expect((await enviar('posiciones', cuerpo, { secreto: 'otro-secreto-cualquiera-0123456789012345678901' })).status).toBe(401);
    expect((await pedir('/ingesta/beisbol-cubano/posiciones', { metodo: 'POST', aplicacion: app, cuerpo: JSON.stringify(cuerpo) })).status).toBe(401);
    // Firma válida para «bateo» reutilizada en «posiciones».
    const texto = JSON.stringify(cuerpo);
    const fecha = String(Math.floor(Date.now() / 1000));
    const nonce = 'a'.repeat(32);
    const r = await pedir('/ingesta/beisbol-cubano/posiciones', {
      metodo: 'POST',
      aplicacion: app,
      cabeceras: { 'X-Ingesta-Fecha': fecha, 'X-Ingesta-Nonce': nonce, 'X-Ingesta-Firma': await firmarIngesta(SECRETO, fecha, nonce, 'bateo', texto) },
      cuerpo: texto,
    });
    expect(r.status).toBe(401);
    expect(await kv('posiciones')).toBeNull();
  });

  it('un cuerpo alterado tras firmar no pasa', async () => {
    const fecha = String(Math.floor(Date.now() / 1000));
    const nonce = 'b'.repeat(32);
    const firma = await firmarIngesta(SECRETO, fecha, nonce, 'posiciones', JSON.stringify(envio(POSICIONES)));
    const r = await pedir('/ingesta/beisbol-cubano/posiciones', {
      metodo: 'POST',
      aplicacion: app,
      cabeceras: { 'X-Ingesta-Fecha': fecha, 'X-Ingesta-Nonce': nonce, 'X-Ingesta-Firma': firma },
      cuerpo: JSON.stringify(envio(POSICIONES, hace(0.5))),
    });
    expect(r.status).toBe(401);
  });

  it('fecha fuera de ±5 min → 401', async () => {
    expect((await enviar('posiciones', envio(POSICIONES), { fecha: String(Math.floor(Date.now() / 1000) - 400) })).status).toBe(401);
    expect((await enviar('posiciones', envio(POSICIONES), { fecha: String(Math.floor(Date.now() / 1000) + 400) })).status).toBe(401);
  });

  it('el mismo envío firmado no se procesa dos veces (nonce)', async () => {
    const nonce = 'c'.repeat(32);
    const fecha = String(Math.floor(Date.now() / 1000));
    expect((await enviar('posiciones', envio(POSICIONES), { nonce, fecha })).status).toBe(200);
    expect((await enviar('posiciones', envio(POSICIONES), { nonce, fecha })).status).toBe(409);
  });

  it('cuerpo excesivo → 413 y JSON roto → 400', async () => {
    expect((await enviar('posiciones', null, { texto: `{"x":"${'a'.repeat(300_000)}"}` })).status).toBe(413);
    expect((await enviar('posiciones', null, { texto: '{no es json' })).status).toBe(400);
  });

  it('parte desconocida → 404', async () => {
    expect((await enviar('otra', envio(POSICIONES))).status).toBe(404);
  });
});

describe('POST /ingesta/beisbol-cubano/{parte}: validación y publicación', () => {
  it.each([
    ['equipo desconocido', () => envio({ ...POSICIONES, grupos: [{ titulo: 'A', equipos: [fila('XXX', 1, 1)] }] })],
    ['campo desconocido en la raíz', () => ({ ...envio(POSICIONES), extra: 1 })],
    ['estadística desconocida', () => envio({ ...BATEO, jugadores: [{ ...BATEO.jugadores[0], estadisticas: { ...BATEO.jugadores[0]?.estadisticas, foto: 'x' } }] })],
    ['cero inventado como texto', () => envio({ ...BATEO, jugadores: [{ ...BATEO.jugadores[0], estadisticas: { ...BATEO.jugadores[0]?.estadisticas, ave: '.250' } }] })],
    ['grupo equivocado', () => envio({ ...BATEO, grupo: 'pitcheo' })],
    ['ids repetidos', () => envio({ ...BATEO, jugadores: [BATEO.jugadores[0], BATEO.jugadores[0]] })],
  ])('422 y sin escribir: %s', async (_nombre, hacer) => {
    const r = await enviar('bateo', hacer());
    expect(r.status).toBe(422);
    expect(await kv('bateo')).toBeNull();
  });

  it('publica una escritura con crédito, audita y no deja secretos', async () => {
    const r = await enviar('bateo', envio(BATEO));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ exito: true, datos: { resultado: 'publicada', escrituras: 1 } });
    const guardada = esquemaInstantaneaBeisbol.bateo.parse(JSON.parse((await kv('bateo')) as string));
    expect(guardada.datos.jugadores).toHaveLength(5);
    expect(guardada.fuentes[0]?.enlace).toBe('https://www.beisbolcubano.cu/');
    const { results } = await env.REGISTRO_D1.prepare("SELECT actor_id, detalles_sanitizados FROM eventos_auditoria WHERE tipo = 'ingesta.beisbol-cubano'").all<{ actor_id: string; detalles_sanitizados: string }>();
    expect(results[0]?.actor_id).toBe('zonadestrike');
    expect(results[0]?.detalles_sanitizados).not.toContain(SECRETO);
  });

  it('fuente sin aprobar → 409 y nada escrito (los nonces ya gastados no importan)', async () => {
    await env.REGISTRO_D1.exec("UPDATE fuentes_servicio SET estado = 'pendiente' WHERE id = 'zonadestrike-beisbol'");
    expect((await enviar('bateo', envio(BATEO))).status).toBe(409);
    expect(await kv('bateo')).toBeNull();
  });

  it('envío del futuro o de hace más de 48 h → 422', async () => {
    expect((await enviar('bateo', envio(BATEO, new Date(Date.now() + 3_600_000).toISOString()))).status).toBe(422);
    expect((await enviar('bateo', envio(BATEO, hace(49)))).status).toBe(422);
  });

  it('idempotente: mismo contenido no vuelve a escribir; uno anterior no retrocede', async () => {
    await enviar('bateo', envio(BATEO, hace(3)));
    const r = await enviar('bateo', envio(BATEO, hace(2)));
    expect(await r.json()).toMatchObject({ datos: { resultado: 'sin_cambios', escrituras: 0 } });
    const distinto = { ...BATEO, jugadores: BATEO.jugadores.slice(0, 2) };
    expect((await enviar('bateo', envio(distinto, hace(5)))).status).toBe(409);
    expect(await (await enviar('bateo', envio(distinto, hace(1)))).json()).toMatchObject({ datos: { resultado: 'publicada' } });
  });

  it(`presupuesto: tras ${MAXIMO_ESCRITURAS_BEISBOL_DIA} escrituras al día responde 429 y conserva lo último`, async () => {
    await enviar('bateo', envio(BATEO, hace(3)));
    for (let i = 0; i < MAXIMO_ESCRITURAS_BEISBOL_DIA - 1; i++) {
      await env.REGISTRO_D1.prepare("INSERT INTO ejecuciones (id, servicio_id, inicio, fin, resultado, llamadas, escritura) VALUES (?, 'beisbol-cubano', ?, ?, 'publicada', 0, 1)").bind(crypto.randomUUID(), new Date().toISOString(), new Date().toISOString()).run();
    }
    const distinto = { ...BATEO, jugadores: BATEO.jugadores.slice(0, 3) };
    const r = await enviar('bateo', envio(distinto, hace(1)));
    expect(r.status).toBe(429);
    expect(esquemaInstantaneaBeisbol.bateo.parse(JSON.parse((await kv('bateo')) as string)).datos.jugadores).toHaveLength(5);
  });
});

describe('GET /v1/beisbol-cubano', () => {
  let clave = '';
  const get = (ruta: string) => pedir(`/v1/beisbol-cubano${ruta}`, { clave, aplicacion: app });
  beforeAll(async () => {
    ({ clave } = await crearAplicacion({ limiteDiario: 5000, limiteMinuto: 1000, servicios: ['beisbol-cubano'] }));
  });
  const publicar = async () => {
    for (const [parte, datos] of [['posiciones', POSICIONES], ['bateo', BATEO], ['pitcheo', PITCHEO]] as const) expect((await enviar(parte, envio(datos))).status).toBe(200);
  };

  it('publicado desde 0057; sin datos publicados, 503', async () => {
    await activarServicio('beisbol-cubano');
    expect((await get('')).status).toBe(503);
    expect((await get('/jugadores')).status).toBe(503);
    expect((await get('/lideres')).status).toBe(503);
  });

  it('posiciones por grupo con nombre de equipo y orden de la fuente', async () => {
    await activarServicio('beisbol-cubano');
    await publicar();
    const cuerpo = await (await get('')).json<{ datos: { grupo: string; posicion: number; equipo: string; equipoNombre: string }[]; metadatos: { advertencias: string[] } }>();
    expect(cuerpo.datos.map((d) => `${d.grupo}:${d.posicion}:${d.equipo}`)).toEqual(['Grupo A:1:IND', 'Grupo A:2:PRI', 'Grupo B:1:VCL']);
    expect(cuerpo.datos[0]?.equipoNombre).toBe('Industriales');
    expect(cuerpo.metadatos.advertencias.join(' ')).toContain('beisbolcubano.cu');
    const b = await (await get('?grupo=b')).json<{ datos: { equipo: string }[] }>();
    expect(b.datos.map((d) => d.equipo)).toEqual(['VCL']);
    expect((await (await get('?equipo=PRI')).json<{ datos: unknown[] }>()).datos).toHaveLength(1);
    expect((await get('?equipo=ZZZ')).status).toBe(400);
  });

  it('líderes: conteos sin mínimo, tasas con mínimo inferido, empates con el mismo lugar', async () => {
    await activarServicio('beisbol-cubano');
    await publicar();
    const jonrones = await (await get('/lideres?categoria=bateo&estadistica=hr')).json<{ datos: { lugar: number; id: string }[] }>();
    // 5, 5, 2, 0 (null no entra); el que no tiene dato nunca es líder.
    expect(jonrones.datos.map((d) => `${d.lugar}:${d.id}`)).toEqual(['1:ind-ejemplo-dos', '1:ind-ejemplo-uno', '3:sin-ejemplo-cinco', '4:pri-ejemplo-tres']);
    const promedio = await (await get('/lideres?estadistica=ave')).json<{ datos: { id: string; calificado: boolean }[]; metadatos: { advertencias: string[] } }>();
    expect(promedio.datos.map((d) => d.id)).not.toContain('pri-ejemplo-tres');
    expect(promedio.datos.every((d) => d.calificado)).toBe(true);
    expect(promedio.metadatos.advertencias.join(' ')).toContain('12 juegos');
    const todos = await (await get('/lideres?estadistica=ave&calificados=false')).json<{ datos: { id: string; calificado: boolean }[] }>();
    expect(todos.datos[0]).toMatchObject({ id: 'pri-ejemplo-tres', calificado: false });
    const menor = await (await get('/lideres?categoria=pitcheo&estadistica=pcl')).json<{ datos: { id: string }[] }>();
    // Menor es mejor; B tiene solo 20 outs (< 3 × 12 = 36) y no califica; C no tiene dato.
    expect(menor.datos.map((d) => d.id)).toEqual(['ind-lanzador-a']);
    expect((await get('/lideres?categoria=pitcheo&estadistica=pcl&cantidad=1')).status).toBe(200);
  });

  it('líderes sin tabla de posiciones (temporada terminada): juegos del equipo que menos jugó según fildeo y aviso de postemporada', async () => {
    await activarServicio('beisbol-cubano');
    const fildero = (id: string, equipo: string, jj: number) => ({
      id, nombre: id, equipo, posicion: 'IF',
      estadisticas: { jj, ji: jj, outs: jj * 27, po: 10, a: 5, e: 1, tl: 16, ave: 0.95, fr: 1, dp: 1, pb: null, posiciones: '1B' },
    });
    // IND jugó postemporada (14 juegos); PRI no (12): el mínimo sale de los 12 de PRI → 2.7 × 12 = 32 CB.
    const FILDEO = { edicion: 'SERIE DE PRUEBA', grupo: 'fildeo', jugadores: [fildero('ind-f', 'IND', 14), fildero('pri-f', 'PRI', 12), fildero('pri-g', 'PRI', 9)] };
    for (const [parte, datos] of [['bateo', BATEO], ['fildeo', FILDEO]] as const) expect((await enviar(parte, envio(datos))).status).toBe(200);
    const r = await (await get('/lideres?estadistica=ave')).json<{ datos: { id: string }[]; metadatos: { advertencias: string[] } }>();
    expect(r.datos.map((d) => d.id)).not.toContain('pri-ejemplo-tres');
    const avisos = r.metadatos.advertencias.join(' ');
    expect(avisos).toContain('12 juegos');
    expect(avisos).toContain('incluyen la postemporada');
  });

  it('líderes: estadística que no existe en la categoría → 400', async () => {
    await activarServicio('beisbol-cubano');
    expect((await get('/lideres?categoria=pitcheo&estadistica=dobles')).status).toBe(400);
    expect((await get('/lideres?categoria=fildeo&estadistica=posiciones')).status).toBe(400);
    expect((await get('/lideres?cantidad=99')).status).toBe(400);
  });

  it('jugadores: filtra, ordena con los null al final y pagina', async () => {
    await activarServicio('beisbol-cubano');
    await publicar();
    const porHr = await (await get('/jugadores?orden=hr')).json<{ datos: { id: string; estadisticas: { hr: number | null } }[] }>();
    expect(porHr.datos.map((d) => d.id).at(-1)).toBe('vcl-ejemplo-cuatro');
    expect(porHr.datos.find((d) => d.id === 'vcl-ejemplo-cuatro')?.estadisticas.hr).toBeNull();
    const ascendente = await (await get('/jugadores?orden=hr&sentido=asc')).json<{ datos: { id: string }[] }>();
    expect(ascendente.datos[0]?.id).toBe('pri-ejemplo-tres');
    expect(ascendente.datos.at(-1)?.id).toBe('vcl-ejemplo-cuatro');
    expect((await (await get('/jugadores?equipo=IND')).json<{ datos: unknown[] }>()).datos).toHaveLength(2);
    expect((await (await get('/jugadores?q=TRES')).json<{ datos: unknown[] }>()).datos).toHaveLength(1);
    const pagina = await (await get('/jugadores?cantidad=2&pagina=2')).json<{ datos: unknown[]; metadatos: { paginacion: { hayMas: boolean } } }>();
    expect(pagina.datos).toHaveLength(2);
    expect(pagina.metadatos.paginacion.hayMas).toBe(true);
    const lanzadores = await (await get('/jugadores?grupo=pitcheo&posicion=P&campos=nombre')).json<{ datos: Record<string, unknown>[] }>();
    expect(lanzadores.datos[0]).toEqual({ id: expect.any(String), nombre: expect.any(String) });
    expect((await get('/jugadores?grupo=pitcheo&orden=dobles')).status).toBe(400);
    expect((await get('/jugadores?grupo=fildeo')).status).toBe(503);
  });

  it('datos viejos: se sirven con su fecha real y la advertencia, y caducan en el límite', async () => {
    await activarServicio('beisbol-cubano');
    const generado = hace(24 * 60);
    const instantanea = {
      version: 1,
      servicio: 'beisbol-cubano',
      segmento: 'posiciones',
      versionDatos: 'beisbol-cubano-posiciones-prueba',
      fechaActualizacion: generado,
      fechaCaducidad: hace(24 * 60 - 30),
      fechaLimite: new Date(Date.now() + 3_600_000).toISOString(),
      esFixture: false,
      fuentes: [{ nombre: 'Federación Cubana de Béisbol', enlace: 'https://www.beisbolcubano.cu/', atribucion: 'Federación Cubana de Béisbol' }],
      datos: POSICIONES,
    };
    await env.DATOS_KV.put('datos:1:beisbol-cubano:posiciones', JSON.stringify(instantanea));
    const cuerpo = await (await get('')).json<{ metadatos: { desactualizado: boolean; fechaActualizacion: string; advertencias: string[] } }>();
    expect(cuerpo.metadatos).toMatchObject({ desactualizado: true, fechaActualizacion: generado });
    expect(cuerpo.metadatos.advertencias.join(' ')).toContain('puede no estar en juego');
    await env.DATOS_KV.put('datos:1:beisbol-cubano:posiciones', JSON.stringify({ ...instantanea, fechaLimite: hace(1) }));
    expect((await get('')).status).toBe(503);
  });
});
