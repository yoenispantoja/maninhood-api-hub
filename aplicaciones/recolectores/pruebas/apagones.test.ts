import { env } from 'cloudflare:workers';
import { esquemaInstantaneaApagones } from '@maninhood/contratos';
import { beforeEach, describe, expect, it } from 'vitest';
import portada from '../../../pruebas/fixtures/apagones/portada-cibercuba-2026-12-21.html';
import { colectorApagones, convertirPortada } from '../src/colectores/apagones.js';
import { ejecutarColector, type EntornoColectores } from '../src/colectores/ejecutor.js';

// 08:00 en La Habana (UTC−4); la portada de la fixture dice «Actualizado … a las 04:11» (08:11 UTC).
const AHORA = new Date('2026-12-21T12:00:00Z');
const entorno = (): EntornoColectores => ({ ...env, MODO: 'staging', RECOLECCION_HABILITADA: 'true', MAXIMO_LLAMADAS_DIA: '150', MAXIMO_ESCRITURAS_DIA: '250' });
const CLAVE = 'datos:1:apagones:nacional';
const mas = (horas: number) => new Date(AHORA.getTime() + horas * 3_600_000);

describe('apagones: conversión de la portada (función pura, solo fixtures)', () => {
  const { datos, actualizadoEn } = convertirPortada(portada, AHORA);

  it('la hora de actualización sale de la propia portada, en hora de Cuba', () => {
    expect(actualizadoEn.toISOString()).toBe('2026-12-21T08:11:00.000Z');
  });

  it('parte nacional: previsión del pico, última medición y cierre anterior, con su fecha', () => {
    expect(datos.parte).toEqual({
      fecha: '2026-12-19',
      disponibilidadMw: 1045,
      demandaMw: 2750,
      deficitMw: 1705,
      afectacionPrevistaMw: 1735,
      ultimaMedicion: { hora: '06:00', disponibilidadMw: 1045, demandaMw: 2135 },
      cierreAnterior: { fecha: '2026-12-18', afectacionMaximaMw: 1640 },
    });
  });

  it('estado de la red y unidades: solo las de estado reconocido (las «sin reporte» no se inventan)', () => {
    expect(datos.red).toEqual({ estado: 'interconectado' });
    expect(datos.centrales).toHaveLength(13);
    expect(datos.centrales?.[0]).toEqual({ central: 'Máximo Gómez', unidad: 5, estado: 'desconectada' });
    expect(datos.centrales?.filter((u) => u.estado === 'averia')).toHaveLength(5);
    expect(datos.centrales?.some((u) => u.central === 'Antonio Guiteras')).toBe(false);
  });

  it('incidencias: hora de Cuba con desplazamiento, lugar, causa y entidad; sin el titular del medio', () => {
    expect(datos.incidencias).toHaveLength(6);
    expect(datos.incidencias?.[2]).toEqual({
      momento: '2026-12-21T03:38:00-04:00',
      tipo: 'Reporte local de apagón',
      programada: false,
      lugar: 'Circuito 2250 Imias-Esmeralda (2250); Poblado Jaronu Brasil, Esmeralda y Poblado Manga Larga',
      causa: 'déficit de generación',
      fuente: 'Empresa Eléctrica Camagüey',
    });
    expect(datos.incidencias?.[0]?.causa).toBeNull();
  });

  it('el resultado valida contra el contrato y no arrastra prosa editorial', () => {
    const salida = JSON.stringify(datos);
    expect(salida).not.toMatch(/Resumen de CiberCuba|Observatorio|circuitos apagables/);
    const instantanea = { version: 1, servicio: 'apagones', segmento: 'nacional', versionDatos: 'x', fechaActualizacion: actualizadoEn.toISOString(), fechaCaducidad: mas(12).toISOString(), fechaLimite: mas(36).toISOString(), esFixture: false, fuentes: [{ nombre: 'CiberCuba', enlace: 'https://www.cibercuba.com/apagones/', atribucion: 'CiberCuba' }], datos };
    expect(esquemaInstantaneaApagones.safeParse(instantanea).success).toBe(true);
  });

  it('un valor cuya fecha no coincide con la del parte queda en null (nunca se mezcla un día con otro)', () => {
    const torcida = portada.replace('<p class="meta-note">19 dic 2026</p></article><article class="kpi-card"><p class="kpi-label">Demanda prevista para el pico', '<p class="meta-note">18 dic 2026</p></article><article class="kpi-card"><p class="kpi-label">Demanda prevista para el pico');
    const { datos: d } = convertirPortada(torcida, AHORA);
    expect(d.parte).toMatchObject({ fecha: '2026-12-19', disponibilidadMw: null, demandaMw: 2750 });
  });

  it('sin el bloque del parte: parte null pero el resto se conserva', () => {
    const sin = portada.replaceAll('Pronóstico · ', 'Otra cosa · ');
    const { datos: d } = convertirPortada(sin, AHORA);
    expect(d.parte).toBeNull();
    expect(d.centrales).not.toBeNull();
  });

  it('estado de la red: caída total, recuperación; incoherencia con el rótulo o estado desconocido → null', () => {
    const con = (valor: string) => convertirPortada(portada.replace('data-network-state="connected"', `data-network-state="${valor}"`), AHORA).datos.red.estado;
    expect(con('disconnected')).toBe('caida_total');
    expect(con('recovering')).toBe('recuperacion');
    expect(con('unknown')).toBeNull();
    expect(convertirPortada(portada.replace('SEN interconectado', 'Otro rótulo'), AHORA).datos.red.estado).toBeNull();
    expect(convertirPortada(portada.replace('</div><details>', '<i data-network-state="connected"></i></div><details>'), AHORA).datos.red.estado).toBeNull();
  });

  it('incidencias sin hora, lugar o entidad se descartan; las duplicadas se cuentan una vez; tope de 10', () => {
    const item = (n: number, extra = '') => `<li class="timeline-item" data-event-type="planned_outage"><time datetime="2026-12-21T0${n % 10}:00"></time><span class="event-type-pill">Apagón programado</span><p class="event-location">Circuito ${n}</p>${extra}<p class="event-attribution">Fuente: Empresa X</p></li>`;
    const mal = '<li class="timeline-item"><span class="event-type-pill">Sin hora</span><p class="event-location">Y</p><p class="event-attribution">Fuente: Z</p></li>';
    const html = portada.replace(/<section class="section home-section" id="eventos">.*<\/ol>/s, `<section class="section home-section" id="eventos"><ol class="timeline">${mal}${item(1)}${item(1)}${Array.from({ length: 14 }, (_, n) => item(n + 2)).join('')}</ol>`);
    const { datos: d } = convertirPortada(html, AHORA);
    expect(d.incidencias).toHaveLength(10);
    expect(d.incidencias?.[0]).toMatchObject({ programada: true, lugar: 'Circuito 1' });
    expect(d.incidencias?.filter((i) => i.lugar === 'Circuito 1')).toHaveLength(1);
  });

  it.each([
    ['sin ninguna estructura reconocible', '<html><body><h1>Mantenimiento</h1></body></html>', 'estructura esperada'],
    ['sin hora de actualización', portada.replace('Actualizado', 'Revisado'), 'hora de actualización'],
    ['portada de hace más de 36 h', portada.replace('21 de diciembre de 2026 a las 04:11', '19 de diciembre de 2026 a las 04:11'), 'desactualizada'],
    ['hora en el futuro', portada.replace('21 de diciembre de 2026 a las 04:11', '22 de diciembre de 2026 a las 04:11'), 'futuro'],
    ['documento hostil (demasiados elementos)', portada.replace('</ol>', `${'<b>'.repeat(130)}</ol>`), 'no analizable'],
  ])('rechaza: %s', (_n, html, mensaje) => {
    expect(() => convertirPortada(html, AHORA)).toThrow(mensaje);
  });
});

/** fetch falso de CiberCuba: sirve la fixture, cuenta peticiones y entiende la lectura condicional. */
function cibercuba(opciones: { robots?: string; estado?: number; cuerpo?: string; etag?: string } = {}) {
  const peticiones: { url: URL; cabeceras: Headers }[] = [];
  const fetchFalso: typeof fetch = async (entrada, init) => {
    const url = new URL(String(entrada instanceof Request ? entrada.url : entrada));
    const cabeceras = new Headers(init?.headers);
    peticiones.push({ url, cabeceras });
    if (url.pathname === '/robots.txt') return new Response(opciones.robots ?? 'User-agent: *\nDisallow: /api/\n', { headers: { 'Content-Type': 'text/plain' } });
    if (opciones.estado) return new Response('no', { status: opciones.estado });
    const etag = opciones.etag ?? '"portada-1"';
    if (cabeceras.get('If-None-Match') === etag) return new Response(null, { status: 304, headers: { ETag: etag } });
    return new Response(opciones.cuerpo ?? portada, { headers: { 'Content-Type': 'text/html', ETag: etag } });
  };
  return { fetch: fetchFalso, peticiones, esperar: async () => undefined };
}
const lecturas = (p: ReturnType<typeof cibercuba>) => p.peticiones.filter((q) => q.url.pathname !== '/robots.txt');
const poner = (estado: string) =>
  env.REGISTRO_D1.exec(`UPDATE fuentes_servicio SET estado = '${estado}', es_ejemplo = 0, lecturas_json = '{}', robots = 'sin_comprobar', robots_comprobado_en = NULL WHERE id = 'cibercuba-apagones'`);

beforeEach(async () => {
  await env.DATOS_KV.delete(CLAVE);
  await env.REGISTRO_D1.exec('DELETE FROM ejecuciones; DELETE FROM ejecuciones_fuente; DELETE FROM incidencias;');
  await poner('aprobado');
});

describe('apagones: ejecutor → KV', () => {
  it('la migración 0024 deja la fuente aprobada con su auditoría de «migracion»', async () => {
    const fuente = await env.REGISTRO_D1.prepare("SELECT estado, formato, url, notas_terminos FROM fuentes_servicio WHERE id = 'cibercuba-apagones'").first<{ estado: string; formato: string; url: string; notas_terminos: string }>();
    expect(fuente).toMatchObject({ estado: 'aprobado', formato: 'html', url: 'https://www.cibercuba.com/apagones/' });
    expect(fuente?.notas_terminos).toContain('retirar al momento si lo piden');
    const evento = await env.REGISTRO_D1.prepare("SELECT actor_id, tipo FROM eventos_auditoria WHERE objeto_id = 'cibercuba-apagones'").first();
    expect(evento).toEqual({ actor_id: 'migracion', tipo: 'fuente-servicio.estado' });
  });

  it('aprobada: robots.txt + una sola lectura de la portada, una escritura y crédito a CiberCuba con enlace', async () => {
    const p = cibercuba();
    const r = await ejecutarColector(entorno(), colectorApagones, AHORA, p, { modo: 'ciclo' });
    expect(r).toMatchObject({ resultado: 'publicada', escrituras: 1, llamadas: 2 });
    expect(lecturas(p)).toHaveLength(1);
    expect(lecturas(p)[0]?.url.href).toBe('https://www.cibercuba.com/apagones/');
    const guardada = esquemaInstantaneaApagones.parse(await env.DATOS_KV.get(CLAVE, 'json'));
    expect(guardada.fuentes).toEqual([{ nombre: 'CiberCuba · Observatorio de Apagones (portada)', enlace: 'https://www.cibercuba.com/apagones/', atribucion: 'CiberCuba' }]);
    expect(guardada.esFixture).toBe(false);
    expect(guardada.fechaActualizacion).toBe('2026-12-21T08:11:00.000Z');
    expect(guardada.fechaCaducidad).toBe('2026-12-21T20:11:00.000Z');
    expect(guardada.datos.parte?.afectacionPrevistaMw).toBe(1735);
  });

  it('la segunda lectura es condicional (If-None-Match): 304 → sin cambios y sin escribir', async () => {
    await ejecutarColector(entorno(), colectorApagones, AHORA, cibercuba(), { modo: 'manual' });
    const p = cibercuba();
    const r = await ejecutarColector(entorno(), colectorApagones, mas(8), p, { modo: 'manual' });
    expect(r).toMatchObject({ resultado: 'sin_cambios', escrituras: 0 });
    expect(lecturas(p)[0]?.cabeceras.get('If-None-Match')).toBe('"portada-1"');
  });

  it('en ciclo respeta las 8 h entre pasadas: no vuelve a leer antes', async () => {
    await ejecutarColector(entorno(), colectorApagones, AHORA, cibercuba(), { modo: 'ciclo' });
    const p = cibercuba();
    expect(await ejecutarColector(entorno(), colectorApagones, mas(2), p, { modo: 'ciclo' })).toMatchObject({ resultado: 'omitida', motivo: 'no le toca' });
    expect(p.peticiones).toHaveLength(0);
  });

  it.each(['pendiente', 'pausado', 'rechazado'])('retirada al instante: con la fuente «%s» no hay ni una petición', async (estado) => {
    await poner(estado);
    const p = cibercuba();
    for (const modo of ['ciclo', 'manual'] as const) {
      expect(await ejecutarColector(entorno(), colectorApagones, AHORA, p, { modo })).toMatchObject({ resultado: 'omitida', motivo: 'sin fuente aprobada' });
    }
    expect(p.peticiones).toHaveLength(0);
    expect(await env.DATOS_KV.get(CLAVE)).toBeNull();
  });

  it('robots.txt prohíbe la portada: no se lee, no se esquiva y no se publica', async () => {
    const p = cibercuba({ robots: 'User-agent: *\nDisallow: /apagones\n' });
    const r = await ejecutarColector(entorno(), colectorApagones, AHORA, p, { modo: 'manual' });
    expect(r.resultado).toBe('error');
    expect(r.fuentes[0]).toMatchObject({ resultado: 'bloqueada_robots' });
    expect(lecturas(p)).toHaveLength(0);
    expect(await env.DATOS_KV.get(CLAVE)).toBeNull();
  });

  it('el sitio bloquea el acceso automatizado (403): error, nada publicado y nada de reintentos de elusión', async () => {
    const p = cibercuba({ estado: 403 });
    const r = await ejecutarColector(entorno(), colectorApagones, AHORA, p, { modo: 'manual' });
    expect(r.resultado).toBe('error');
    expect(lecturas(p)).toHaveLength(1);
    expect(await env.DATOS_KV.get(CLAVE)).toBeNull();
  });

  it('una portada con otra estructura no sobrescribe el último valor bueno', async () => {
    await ejecutarColector(entorno(), colectorApagones, AHORA, cibercuba(), { modo: 'manual' });
    const antes = await env.DATOS_KV.get(CLAVE);
    const r = await ejecutarColector(entorno(), colectorApagones, mas(8), cibercuba({ cuerpo: '<html><body>Rediseño</body></html>', etag: '"portada-2"' }), { modo: 'manual' });
    expect(r.resultado).toBe('error');
    expect(await env.DATOS_KV.get(CLAVE)).toBe(antes);
  });

  it('una respuesta que supera el tope de tamaño se rechaza', async () => {
    const r = await ejecutarColector(entorno(), colectorApagones, AHORA, cibercuba({ cuerpo: `${portada}${' '.repeat(900_000)}` }), { modo: 'manual' });
    expect(r.resultado).toBe('error');
    expect(await env.DATOS_KV.get(CLAVE)).toBeNull();
  });
});
