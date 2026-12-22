import { env } from 'cloudflare:workers';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  CLAVE_MANIFIESTO,
  esquemaDatosNoticias,
  esquemaRespuestaExito,
  fichasIniciales,
  type FichaServicio,
  type InstantaneaNoticias,
} from '@maninhood/contratos';
import { listarFichas } from '../src/motor/fichas-d1.js';
import { ORIGEN_PORTAL, SECRETO_ADMIN_PRUEBAS, appCon, crearAplicacion, pedir, recolectorFalso } from './ayudantes.js';

const app = appCon();
const admin = (ruta: string, opciones: { metodo?: string; cuerpo?: unknown; token?: string | null; origen?: string; aplicacion?: { fetch: typeof app.fetch } } = {}) =>
  pedir(`/admin/v1${ruta}`, {
    metodo: opciones.metodo ?? 'GET',
    aplicacion: opciones.aplicacion ?? app,
    cabeceras: {
      ...(opciones.token !== null && { Authorization: `Bearer ${opciones.token ?? SECRETO_ADMIN_PRUEBAS}` }),
      ...(opciones.cuerpo !== undefined && { 'Content-Type': 'application/json' }),
    },
    ...(opciones.origen && { origen: opciones.origen }),
    ...(opciones.cuerpo !== undefined && { cuerpo: JSON.stringify(opciones.cuerpo) }),
  });
const ciclo = (id: string, destino: string) => admin(`/servicios/${id}/ciclo`, { metodo: 'POST', cuerpo: { destino } });

let clave = '';
beforeAll(async () => {
  ({ clave } = await crearAplicacion({ limiteDiario: 1000, servicios: ['hora', 'efemerides', 'divisas', 'noticias'] }));
});

describe('fichas de servicio', () => {
  it('la migración deja en D1 exactamente las fichas iniciales del contrato', async () => {
    const enD1 = (await listarFichas(env.REGISTRO_D1)).map(({ actualizadoEn, ...f }) => f);
    const esperadas = [...fichasIniciales].sort((a, b) => a.id.localeCompare(b.id));
    expect(enD1).toEqual(esperadas);
  });

  it('ningún servicio de la plataforma se anuncia como «datos de prueba»: todos sirven datos reales o responden error', () => {
    expect(fichasIniciales.filter((f) => f.datosDePrueba).map((f) => f.id)).toEqual([]);
  });
});

describe('/admin/v1: autenticación', () => {
  it('sin token o con token erróneo → 401, sin revelar nada', async () => {
    expect((await admin('/servicios', { token: null })).status).toBe(401);
    const r = await admin('/servicios', { token: 'x'.repeat(40) });
    expect(r.status).toBe(401);
    expect(await r.json()).toMatchObject({ exito: false, error: { codigo: 'TOKEN_NO_VALIDO' } });
  });

  it('origen ajeno al portal → 403; preflight del portal → 204 con CORS exacto', async () => {
    expect((await admin('/servicios', { origen: 'https://malicioso.example' })).status).toBe(403);
    const pre = await admin('/servicios', { metodo: 'OPTIONS', token: null, origen: ORIGEN_PORTAL });
    expect(pre.status).toBe(204);
    expect(pre.headers.get('Access-Control-Allow-Origin')).toBe(ORIGEN_PORTAL);
    expect(pre.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');
  });

  it('sin SECRETO_ADMIN configurado → 503 (nunca acceso libre)', async () => {
    const sinSecreto = appCon({ secretoAdmin: undefined });
    expect((await admin('/servicios', { aplicacion: sinSecreto })).status).toBe(503);
  });

  it('secreto de ejemplo o corto → 503, aunque el token coincida', async () => {
    for (const secretoAdmin of ['cambia-esto-por-64-caracteres-hex-aleatorios-npm-run-semilla', 'corto-pero-igual']) {
      const app2 = appCon({ secretoAdmin });
      expect((await admin('/servicios', { aplicacion: app2, token: secretoAdmin })).status).toBe(503);
    }
  });

  it('token erróneo no toca el DO de cuotas públicas; los fallos se limitan por IP', async () => {
    const llamadas: string[] = [];
    const gobernador = { reservar: () => { llamadas.push('reservar'); return Promise.reject(new Error('no debe usarse')); } };
    let fallos = 0;
    const limitadorAdmin = {
      admitirAdmin: async () => { llamadas.push('admitir'); return true; },
      registrarFalloAdmin: async (origen: string) => { llamadas.push(`fallo:${origen}`); return ++fallos <= 2; },
    };
    const app2 = appCon({ gobernador, limitadorAdmin });
    const conIp = (token: string) =>
      app2.fetch(new Request('http://local.test/admin/v1/servicios', { headers: { Authorization: `Bearer ${token}`, 'CF-Connecting-IP': '203.0.113.7' } }), env);
    expect((await conIp('x'.repeat(50))).status).toBe(401);
    expect((await conIp('x'.repeat(50))).status).toBe(401);
    const tercera = await conIp('x'.repeat(50));
    expect(tercera.status).toBe(429);
    expect(tercera.headers.get('Retry-After')).toBe('60');
    expect(llamadas).toEqual(['fallo:203.0.113.7', 'fallo:203.0.113.7', 'fallo:203.0.113.7']);
    // El operador con el token correcto sigue entrando.
    expect((await conIp(SECRETO_ADMIN_PRUEBAS)).status).toBe(200);
    expect(llamadas.at(-1)).toBe('admitir');
  });

  it('límite global de peticiones autenticadas → 429', async () => {
    const limitada = appCon({ limitadorAdmin: { admitirAdmin: async () => false, registrarFalloAdmin: async () => true } });
    const r = await admin('/servicios', { aplicacion: limitada });
    expect(r.status).toBe(429);
    expect(r.headers.get('Retry-After')).toBe('60');
  });

  it('el DO «admin» cuenta fallos por origen y minuto', async () => {
    const limitador = env.CUOTAS_DO.getByName('admin-prueba-fallos');
    const t = Date.parse('2026-12-19T10:00:00Z');
    for (let i = 0; i < 3; i++) expect(await limitador.registrarFalloAdmin('198.51.100.1', t, 3)).toBe(true);
    expect(await limitador.registrarFalloAdmin('198.51.100.1', t, 3)).toBe(false);
    expect(await limitador.registrarFalloAdmin('198.51.100.2', t, 3)).toBe(true);
    expect(await limitador.registrarFalloAdmin('198.51.100.1', t + 60_000, 3)).toBe(true);
  });

  it('no usa claves ni cuotas públicas: una clave de API no abre la administración', async () => {
    const r = await pedir('/admin/v1/servicios', { clave, aplicacion: app });
    expect(r.status).toBe(401);
  });
});

describe('ciclo de vida desde la administración', () => {
  beforeEach(async () => {
    await env.REGISTRO_D1.exec("UPDATE fichas_servicio SET ciclo = 'en_pruebas' WHERE id IN ('efemerides', 'divisas'); DELETE FROM eventos_auditoria;");
  });

  it('borrador no salta a publicado; en pruebas sí; queda auditado y se sirve por /v1', async () => {
    expect(await (await ciclo('frases', 'publicado')).json()).toMatchObject({ error: { codigo: 'TRANSICION_NO_PERMITIDA' } });
    expect(await (await ciclo('frases', 'en_pruebas')).json()).toMatchObject({ error: { mensaje: 'El contrato de la ficha no está implementado todavía.' } });

    expect((await pedir('/v1/divisas', { clave, aplicacion: app })).status).toBe(404);
    const r = await ciclo('divisas', 'publicado');
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ datos: { ciclo: 'publicado', transiciones: ['pausado'] } });
    // Ya publicado: sin instantánea devuelve 503 de datos, no 404.
    expect(await (await pedir('/v1/divisas', { clave, aplicacion: app })).json()).toMatchObject({ error: { codigo: 'DATOS_NO_DISPONIBLES' } });

    expect((await ciclo('divisas', 'pausado')).status).toBe(200);
    expect(await (await pedir('/v1/divisas', { clave, aplicacion: app })).json()).toMatchObject({ error: { codigo: 'SERVICIO_SUSPENDIDO' } });

    const auditoria = await env.REGISTRO_D1.prepare("SELECT actor_id, tipo, objeto_id, detalles_sanitizados FROM eventos_auditoria WHERE tipo = 'servicio.ciclo' ORDER BY fecha").all();
    expect(auditoria.results).toEqual([
      { actor_id: 'operador-secreto', tipo: 'servicio.ciclo', objeto_id: 'divisas', detalles_sanitizados: '{"desde":"en_pruebas","hasta":"publicado"}' },
      { actor_id: 'operador-secreto', tipo: 'servicio.ciclo', objeto_id: 'divisas', detalles_sanitizados: '{"desde":"publicado","hasta":"pausado"}' },
    ]);
  });

  it('fuente externa sin aprobar solo se publica marcada como datos de prueba', async () => {
    const ficha = (await (await admin('/servicios/divisas')).json<{ datos: FichaServicio }>()).datos;
    const { id, ciclo: _c, actualizadoEn, ...datos } = ficha as FichaServicio & Record<string, unknown>;
    const sinMarca = { ...Object.fromEntries(Object.entries(datos).filter(([k]) => !['contratoRegistrado', 'filtrosDisponibles', 'transiciones'].includes(k))), datosDePrueba: false, fuente: { ...ficha.fuente, estado: 'pendiente' } };
    expect((await admin('/servicios/divisas', { metodo: 'PUT', cuerpo: sinMarca })).status).toBe(200);
    expect(await (await ciclo('divisas', 'publicado')).json()).toMatchObject({ error: { mensaje: 'Fuente externa sin aprobar: solo puede publicarse marcada como datos de prueba.' } });
    expect((await admin('/servicios/divisas', { metodo: 'PUT', cuerpo: { ...sinMarca, datosDePrueba: true } })).status).toBe(200);
  });

  it('valida la ficha: filtros fuera del contrato → 422; campos inválidos → 422 con detalle', async () => {
    const ficha = (await (await admin('/servicios/hora')).json<{ datos: Record<string, unknown> }>()).datos;
    const datos = Object.fromEntries(Object.entries(ficha).filter(([k]) => !['id', 'ciclo', 'actualizadoEn', 'contratoRegistrado', 'filtrosDisponibles', 'transiciones'].includes(k)));
    expect(await (await admin('/servicios/hora', { metodo: 'PUT', cuerpo: { ...datos, filtros: ['zonas', 'inventado'] } })).json()).toMatchObject({ error: { codigo: 'FILTRO_NO_ADMITIDO' } });
    const r = await admin('/servicios/hora', { metodo: 'PUT', cuerpo: { ...datos, nombre: '' } });
    expect(r.status).toBe(422);
    expect(await r.json()).toMatchObject({ error: { detalles: [{ campo: 'nombre' }] } });
  });

  it('el catálogo público y el OpenAPI salen del manifiesto: solo lo publicado', async () => {
    await ciclo('efemerides', 'publicado');
    const catalogo = await (await pedir('/catalogo', { aplicacion: app })).json<{ datos: { id: string; estado: string }[] }>();
    const porId = Object.fromEntries(catalogo.datos.map((s) => [s.id, s.estado]));
    expect(porId).toMatchObject({ hora: 'disponible', efemerides: 'disponible', noticias: 'proximamente', horoscopo: 'disponible' });
    expect(porId['divisas']).toBeUndefined(); // en pruebas y no «próximamente»
    expect(porId['frases']).toBeUndefined(); // oculto

    const doc = await (await pedir('/openapi.json', { aplicacion: app })).json<{ paths: Record<string, unknown> }>();
    expect(Object.keys(doc.paths).sort()).toEqual(['/estado', '/v1/beisbol-cubano', '/v1/beisbol-cubano/jugadores', '/v1/beisbol-cubano/lideres', '/v1/ciudades', '/v1/codigos-postales', '/v1/efemerides', '/v1/hora', '/v1/hora/zonas', '/v1/horoscopo', '/v1/marcadores', '/v1/noticias-deportes', '/v1/paises']);
    expect(await env.DATOS_KV.get(CLAVE_MANIFIESTO)).not.toBeNull();
  });
});

// --- Noticias ----------------------------------------------------------------

const fuenteEjemplo = { id: 'ejemplo-cuba', nombre: 'Ejemplo Cuba', enlace: 'https://ejemplo-cuba.maninhood.test/' };
const noticia = (n: number, cambios: Record<string, unknown> = {}) => ({
  id: n.toString(16).padStart(16, '0'),
  titulo: `Ejemplo: titular ${n}`,
  resumen: n % 2 ? `Resumen de ejemplo con béisbol ${n}` : null,
  enlace: `https://ejemplo-cuba.maninhood.test/${n}`,
  fuente: fuenteEjemplo,
  fechaPublicacion: new Date(Date.now() - n * 3_600_000).toISOString(),
  categorias: ['cuba'],
  etiquetas: [],
  idioma: 'es',
  imagen: null,
  ...cambios,
});

function edicion(segmento: string, datos: unknown[]): InstantaneaNoticias {
  const ahora = Date.now();
  return {
    version: 1,
    servicio: 'noticias',
    segmento,
    versionDatos: `edicion-prueba-${segmento}`,
    fechaActualizacion: new Date(ahora).toISOString(),
    fechaCaducidad: new Date(ahora + 3 * 3_600_000).toISOString(),
    fechaLimite: new Date(ahora + 24 * 3_600_000).toISOString(),
    esFixture: true,
    fuentes: [{ nombre: 'Ejemplo Cuba', enlace: 'https://ejemplo-cuba.maninhood.test/', atribucion: 'Fixture de prueba' }],
    datos: datos as InstantaneaNoticias['datos'],
  };
}

describe('/v1/noticias', () => {
  beforeAll(async () => {
    await env.REGISTRO_D1.prepare("UPDATE fichas_servicio SET ciclo = 'publicado' WHERE id = 'noticias'").run();
    await env.DATOS_KV.put(
      'datos:1:noticias:portada',
      JSON.stringify(edicion('portada', [noticia(1), noticia(2, { fuente: { ...fuenteEjemplo, id: 'otra' } }), noticia(3, { etiquetas: ['beisbol'], categorias: ['deportes'] })])),
    );
    await env.DATOS_KV.put('datos:1:noticias:deportes', JSON.stringify(edicion('deportes', [noticia(3, { etiquetas: ['beisbol'], categorias: ['deportes'] })])));
  });

  it('sirve la portada con atribución, frescura y aviso de datos de prueba', async () => {
    const r = await pedir('/v1/noticias', { clave, aplicacion: app });
    expect(r.status).toBe(200);
    const cuerpo = esquemaRespuestaExito(esquemaDatosNoticias).parse(await r.json());
    expect(cuerpo.datos).toHaveLength(3);
    expect(cuerpo.datos[0]).toMatchObject({ fuente: fuenteEjemplo, enlace: 'https://ejemplo-cuba.maninhood.test/1' });
    expect(cuerpo.datos[0]?.frescura).toBeGreaterThan(0.9);
    expect(cuerpo.metadatos.advertencias).toContain('Datos de prueba (fixture), sin validez real.');
  });

  it.each([
    ['?categoria=deportes', 1],
    ['?fuente=otra', 1],
    ['?etiqueta=beisbol', 1],
    ['?q=BEISBOL', 2],
    [`?fecha=${new Date().toISOString().slice(0, 10)}`, -1],
    ['?cantidad=1', 1],
  ])('filtro %s', async (consulta, esperadas) => {
    const cuerpo = await (await pedir(`/v1/noticias${consulta}`, { clave, aplicacion: app })).json<{ datos: unknown[] }>();
    if (esperadas >= 0) expect(cuerpo.datos).toHaveLength(esperadas);
    else expect(cuerpo.datos.length).toBeGreaterThan(0);
  });

  it('campos proyecta y conserva id y enlace', async () => {
    const cuerpo = await (await pedir('/v1/noticias?campos=titulo', { clave, aplicacion: app })).json<{ datos: object[] }>();
    expect(Object.keys(cuerpo.datos[0] ?? {}).sort()).toEqual(['enlace', 'id', 'titulo']);
  });

  it('un filtro deshabilitado en la ficha → 400 aunque el contrato lo admita', async () => {
    await env.REGISTRO_D1.prepare(`UPDATE fichas_servicio SET filtros_json = '["categoria"]' WHERE id = 'noticias'`).run();
    const r = await pedir('/v1/noticias?q=hola', { clave, aplicacion: app });
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ error: { codigo: 'PARAMETRO_NO_VALIDO' } });
    await env.REGISTRO_D1.prepare(`UPDATE fichas_servicio SET filtros_json = '["categoria","fuente","etiqueta","fecha","q"]' WHERE id = 'noticias'`).run();
  });

  it('categoría sin edición publicada → 503', async () => {
    expect((await pedir('/v1/noticias?categoria=salud', { clave, aplicacion: app })).status).toBe(503);
  });
});

describe('/admin/v1: fuentes y reglas', () => {
  const datosFuente = {
    nombre: 'Medio de ejemplo',
    editor: 'Editor de ejemplo',
    urlFeed: 'https://medio.example/feed.xml',
    urlSitio: 'https://medio.example/',
    urlTerminos: null,
    formato: 'auto',
    idioma: 'es',
    categorias: ['cuba'],
    etiquetas: [],
    usoPermitido: 'titular_enlace',
    permiteImagen: false,
    frecuenciaMinutos: 60,
    notasTerminos: '',
  };

  it('las candidatas sembradas están pendientes salvo Asere (0021) , las tres que aprobó Yoenis el 21/12/2026 (0047) y JIT (0055)', async () => {
    const { datos } = await (await admin('/fuentes')).json<{ datos: { id: string; estado: string }[] }>();
    expect(datos.length).toBeGreaterThan(10);
    expect(datos.filter((f) => f.estado !== 'pendiente').map((f) => [f.id, f.estado])).toEqual([['14ymedio', 'aprobado'], ['asere', 'aprobado'], ['cibercuba', 'aprobado'], ['jit', 'aprobado'], ['periodico-cubano', 'aprobado']]);
  });

  it('rechaza URLs peligrosas (IP, localhost, http, puerto) al registrar', async () => {
    for (const urlFeed of ['https://127.0.0.1/feed', 'https://localhost/feed', 'http://medio.example/feed', 'https://medio.example:8443/feed', 'https://intranet.local/feed']) {
      const r = await admin('/fuentes', { metodo: 'POST', cuerpo: { id: 'peligrosa', datos: { ...datosFuente, urlFeed } } });
      expect(r.status, urlFeed).toBe(422);
    }
  });

  it('alta pendiente; aprobar exige términos revisados; editar la URL la devuelve a pendiente', async () => {
    expect((await admin('/fuentes', { metodo: 'POST', cuerpo: { id: 'medio-ejemplo', datos: datosFuente } })).status).toBe(201);
    expect(await (await admin('/fuentes/medio-ejemplo/estado', { metodo: 'POST', cuerpo: { estado: 'aprobado' } })).json()).toMatchObject({ error: { codigo: 'TERMINOS_SIN_REVISAR' } });
    const conTerminos = { ...datosFuente, urlTerminos: 'https://medio.example/terminos', notasTerminos: 'Permite titular y enlace con atribución (revisado).' };
    await admin('/fuentes/medio-ejemplo', { metodo: 'PUT', cuerpo: conTerminos });
    expect(await (await admin('/fuentes/medio-ejemplo/estado', { metodo: 'POST', cuerpo: { estado: 'aprobado' } })).json()).toMatchObject({ datos: { estado: 'aprobado' } });
    const editada = await (await admin('/fuentes/medio-ejemplo', { metodo: 'PUT', cuerpo: { ...conTerminos, urlFeed: 'https://medio.example/otro.xml' } })).json();
    expect(editada).toMatchObject({ datos: { estado: 'pendiente', robots: 'sin_comprobar' } });
  });

  it('«probar» delega en el recolector y queda auditado; si no responde → 502', async () => {
    const { cliente, llamadas } = recolectorFalso({ exito: true, datos: { resultado: 'correcta' } });
    const conRecolector = appCon({ recolector: cliente });
    const r = await admin('/fuentes/cibercuba/probar', { metodo: 'POST', aplicacion: conRecolector });
    expect(await r.json()).toEqual({ exito: true, datos: { resultado: 'correcta' } });
    expect(llamadas).toEqual([{ accion: 'probar-fuente', cuerpo: { fuenteId: 'cibercuba' } }]);
    const caido = appCon({ recolector: { ejecutar: () => Promise.reject(new Error('sin binding')) } });
    // Misma fuente antes de 60 s → enfriamiento; otra fuente sí se prueba.
    const repetida = await admin('/fuentes/cibercuba/probar', { metodo: 'POST', aplicacion: caido });
    expect(repetida.status).toBe(429);
    expect(Number(repetida.headers.get('Retry-After'))).toBeGreaterThan(0);
    expect((await admin('/fuentes/14ymedio/probar', { metodo: 'POST', aplicacion: caido })).status).toBe(502);
    const evento = await env.REGISTRO_D1.prepare("SELECT COUNT(*) AS n FROM eventos_auditoria WHERE tipo = 'fuente.probar'").first();
    expect(evento).toEqual({ n: 2 });
  });

  it('recopilar y publicar tienen enfriamiento; «forzar» solo lo salta en local', async () => {
    await env.REGISTRO_D1.exec("DELETE FROM eventos_auditoria WHERE tipo IN ('noticias.ejecutar', 'noticias.publicar')");
    const { cliente, llamadas } = recolectorFalso({ exito: true, datos: {} });
    const app2 = appCon({ recolector: cliente });
    const ejecutar = (cuerpo: unknown) => admin('/noticias/ejecutar', { metodo: 'POST', cuerpo, aplicacion: app2 });
    expect((await ejecutar({})).status).toBe(200);
    expect((await ejecutar({})).status).toBe(429);
    expect((await ejecutar({ forzar: true })).status).toBe(200); // MODO local en pruebas
    expect(llamadas.map((l) => l.cuerpo)).toEqual([{}, {}]); // «forzar» no viaja al recolector
    expect((await admin('/noticias/publicar', { metodo: 'POST', aplicacion: app2 })).status).toBe(200);
    expect((await admin('/noticias/publicar', { metodo: 'POST', aplicacion: app2 })).status).toBe(429);
  });

  it('las candidatas traen términos revisados y veredicto; elTOQUE no se aprueba sin confirmación expresa', async () => {
    const { datos } = await (await admin('/fuentes')).json<{ datos: { id: string; recomendacion: string | null; urlTerminos: string | null; terminosVerificadosEn: string | null }[] }>();
    const porId = Object.fromEntries(datos.map((f) => [f.id, f]));
    expect(porId['asere']).toMatchObject({ recomendacion: 'recomendada', urlTerminos: 'https://www.asere.com/terminos-y-condiciones/', terminosVerificadosEn: '2026-12-19' });
    expect(porId['eltoque']?.recomendacion).toBe('no_recomendada');
    expect(datos.filter((f) => f.recomendacion === null && f.id !== 'medio-ejemplo')).toEqual([]);
    const sinConfirmar = await admin('/fuentes/eltoque/estado', { metodo: 'POST', cuerpo: { estado: 'aprobado' } });
    expect(await sinConfirmar.json()).toMatchObject({ error: { codigo: 'FUENTE_NO_RECOMENDADA' } });
    // Una fuente sin página de términos (ya revisada) sí se puede aprobar de forma individual.
    expect(await (await admin('/fuentes/granma/estado', { metodo: 'POST', cuerpo: { estado: 'aprobado' } })).json()).toMatchObject({ datos: { estado: 'aprobado' } });
    await admin('/fuentes/granma/estado', { metodo: 'POST', cuerpo: { estado: 'pendiente' } });
  });

  it('aprobar las recomendadas: solo asere; con reservas suma las que tienen términos vistos; nunca las no recomendadas; audita y enfría', async () => {
    await env.REGISTRO_D1.exec("UPDATE fuentes_noticias SET estado = 'pendiente' WHERE id IN ('asere', 'cibercuba', '14ymedio', 'periodico-cubano')");
    const estados = async () => Object.fromEntries((await (await admin('/fuentes')).json<{ datos: { id: string; estado: string }[] }>()).datos.map((f) => [f.id, f.estado]));
    const primera = await (await admin('/fuentes/aprobar-recomendadas', { metodo: 'POST', cuerpo: {} })).json<{ datos: { aprobadas: { id: string }[] } }>();
    expect(primera.datos.aprobadas.map((f) => f.id)).toEqual(['asere']);
    expect((await admin('/fuentes/aprobar-recomendadas', { metodo: 'POST', cuerpo: {} })).status).toBe(429);
    await env.REGISTRO_D1.exec("DELETE FROM eventos_auditoria WHERE tipo = 'fuentes.aprobar_recomendadas'");
    const segunda = await (await admin('/fuentes/aprobar-recomendadas', { metodo: 'POST', cuerpo: { incluirConReservas: true } })).json<{ datos: { aprobadas: { id: string }[] } }>();
    const ids = segunda.datos.aprobadas.map((f) => f.id).sort();
    expect(ids).toEqual(['14ymedio', 'cibercuba', 'diario-de-cuba', 'genbeta', 'periodico-cubano']);
    const despues = await estados();
    for (const id of ['el-pais', 'el-mundo', '20-minutos', 'mundo-deportivo', 'marca', 'mlb-es', 'eltoque', 'granma', 'cubadebate', 'as']) expect(despues[id], id).toBe('pendiente');
    const auditoria = await env.REGISTRO_D1.prepare("SELECT COUNT(*) AS n FROM eventos_auditoria WHERE tipo = 'fuente.estado' AND detalles_sanitizados LIKE '%aprobar-recomendadas%'").first();
    expect(auditoria).toEqual({ n: 6 });
    await env.REGISTRO_D1.exec("UPDATE fuentes_noticias SET estado = 'pendiente' WHERE es_ejemplo = 0");
  });

  it('«recopilar y publicar» encadena los tres pasos, resume y se detiene si uno falla', async () => {
    await env.REGISTRO_D1.exec("DELETE FROM eventos_auditoria WHERE tipo = 'noticias.recopilar_publicar'");
    const { cliente, llamadas } = recolectorFalso({ exito: true, datos: { ok: 1 } });
    const bien = await admin('/noticias/recopilar-y-publicar', { metodo: 'POST', cuerpo: {}, aplicacion: appCon({ recolector: cliente }) });
    expect(await bien.json()).toEqual({ exito: true, datos: { recopilacion: { ok: 1 }, vistaPrevia: { ok: 1 }, publicacion: { ok: 1 } } });
    expect(llamadas.map((l) => l.accion)).toEqual(['ejecutar', 'vista-previa', 'publicar-edicion']);
    expect((await admin('/noticias/recopilar-y-publicar', { metodo: 'POST', cuerpo: {}, aplicacion: appCon({ recolector: cliente }) })).status).toBe(429);
    const pasos: string[] = [];
    const roto = appCon({ recolector: { ejecutar: async (accion) => (pasos.push(accion), { estado: accion === 'vista-previa' ? 500 : 200, cuerpo: {} }) } });
    const fallo = await admin('/noticias/recopilar-y-publicar', { metodo: 'POST', cuerpo: { forzar: true }, aplicacion: roto });
    expect(fallo.status).toBe(502);
    expect(pasos).toEqual(['ejecutar', 'vista-previa']);
  });

  it('reglas: alta, edición, borrado y validación (sin expresiones regulares libres)', async () => {
    const regla = { tipo: 'palabra', valor: 'serie del caribe|caribe*', categoria: 'deportes', etiqueta: 'beisbol', peso: 3, activa: true };
    const creada = await (await admin('/reglas', { metodo: 'POST', cuerpo: regla })).json<{ datos: { id: string } }>();
    expect(creada.datos.id).toMatch(/^r-/);
    expect((await admin(`/reglas/${creada.datos.id}`, { metodo: 'PUT', cuerpo: { ...regla, peso: 5 } })).status).toBe(200);
    expect((await admin('/reglas', { metodo: 'POST', cuerpo: { ...regla, valor: '(a+)+$' } })).status).toBe(422);
    expect((await admin('/reglas', { metodo: 'POST', cuerpo: { ...regla, categoria: null } })).status).toBe(422);
    expect((await admin(`/reglas/${creada.datos.id}`, { metodo: 'DELETE' })).status).toBe(200);
    expect((await admin(`/reglas/${creada.datos.id}`, { metodo: 'DELETE' })).status).toBe(404);
  });
});

// Va al final: publica divisas y deja instantáneas en KV, y las pruebas anteriores parten de «divisas» sin publicar.
describe('retirada de la fuente informal de divisas', () => {
  it('rechazar la fuente deja de servir informal-cuba al instante y el mercado oficial sigue funcionando', async () => {
    const ahora = new Date();
    const futuro = new Date(ahora.getTime() + 36 * 3_600_000).toISOString();
    const instantanea = (segmento: string, datos: unknown, fuente: string) =>
      JSON.stringify({ version: 1, servicio: 'divisas', segmento, versionDatos: `v-${segmento}`, fechaActualizacion: ahora.toISOString(), fechaCaducidad: futuro, fechaLimite: futuro, esFixture: false, fuentes: [{ nombre: fuente, enlace: 'https://www.bc.gob.cu/', atribucion: fuente }], datos });
    await env.DATOS_KV.put('datos:1:divisas:informal-cuba', instantanea('informal-cuba', { fecha: ahora.toISOString().slice(0, 10), tasas: { USD: 968 } }, 'CiberCuba'));
    await env.DATOS_KV.put('datos:1:divisas:oficial-cuba', instantanea('oficial-cuba', { fecha: ahora.toISOString().slice(0, 10), tasas: { USD: { oficial: 24 } } }, 'Banco Central de Cuba'));
    await ciclo('divisas', 'publicado');
    expect((await pedir('/v1/divisas?mercado=informal-cuba', { clave, aplicacion: app })).status).toBe(200);

    const r = await admin('/fuentes-servicio/cibercuba-cambio-informal/estado', { metodo: 'POST', cuerpo: { estado: 'rechazado', motivo: 'Lo pide CiberCuba' } });
    expect(r.status).toBe(200);
    const informal = await pedir('/v1/divisas?mercado=informal-cuba', { clave, aplicacion: app });
    expect(informal.status).toBe(503);
    expect(await env.DATOS_KV.get('datos:1:divisas:informal-cuba')).toBeNull();
    const oficial = await pedir('/v1/divisas?base=USD', { clave, aplicacion: app });
    expect(oficial.status).toBe(200);
    const cuerpo = await oficial.json<{ datos: { tipo: string }[]; metadatos: { advertencias?: string[] } }>();
    expect(cuerpo.datos.length).toBeGreaterThan(0);
    expect(cuerpo.datos.every((d) => d.tipo !== 'informal')).toBe(true);
    expect(cuerpo.metadatos.advertencias?.join(' ')).toContain('informal-cuba no está disponible');
  });
});
