import bccUsd from '../../../../pruebas/fixtures/divisas/bcc-historico-usd-2026-12-19.json';
import wikipediaEn from '../../../../pruebas/fixtures/efemerides/wikipedia-en-ejemplo.json';
import wikipediaEs from '../../../../pruebas/fixtures/efemerides/wikipedia-es-ejemplo.json';
import metEjemplo from '../../../../pruebas/fixtures/tiempo/met-compact-ejemplo.json';

/**
 * Fixtures de los colectores de servicios, servidos SOLO en MODO local por el
 * host reservado `fixtures.maninhood.test` (ver noticias/fixtures.ts). Los datos
 * son sintéticos y las fechas se desplazan a «ahora» para que superen las
 * validaciones de frescura; las instantáneas que los usan salen marcadas como
 * datos de prueba.
 */

const json = (cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { headers: { 'Content-Type': 'application/json' } });
const HORA_MS = 3_600_000;

/** Pronóstico MET sintético con las horas desplazadas a la hora actual y las coordenadas pedidas. */
export function metSintetico(ahora: Date, lat: number, lon: number): unknown {
  const inicioFixture = Date.parse(metEjemplo.properties.timeseries[0]?.time ?? '');
  const desplazamiento = Math.floor(ahora.getTime() / HORA_MS) * HORA_MS - inicioFixture;
  const mover = (iso: string) => new Date(Date.parse(iso) + desplazamiento).toISOString().replace('.000Z', 'Z');
  return {
    ...metEjemplo,
    geometry: { ...metEjemplo.geometry, coordinates: [lon, lat, 10] },
    properties: {
      ...metEjemplo.properties,
      meta: { ...metEjemplo.properties.meta, updated_at: new Date(ahora.getTime() - 30 * 60_000).toISOString().replace(/\.\d+Z$/, 'Z') },
      timeseries: metEjemplo.properties.timeseries.map((e) => ({ ...e, time: mover(e.time) })),
    },
  };
}

/** Respuesta de fixture para una URL del host de fixtures, o null si no es de un colector. */
export function fixtureColector(url: URL, ahora: Date): Response | null {
  if (url.pathname === '/tiempo/compact') {
    const lat = Number(url.searchParams.get('lat'));
    const lon = Number(url.searchParams.get('lon'));
    return Number.isFinite(lat) && Number.isFinite(lon) ? json(metSintetico(ahora, lat, lon)) : new Response('Parámetros no válidos', { status: 400 });
  }
  // /divisas/bcc/historico: forma real del BCC (capturada para USD); las demás monedas escalan la de USD con un factor sintético.
  if (url.pathname === '/divisas/bcc/historico') {
    const moneda = url.searchParams.get('codigoMoneda') ?? '';
    const fecha = url.searchParams.get('fechaInicio') ?? '';
    const indice = ['USD', 'EUR', 'CAD', 'RUB', 'MXN', 'CNY', 'GBP', 'JPY', 'CHF', 'AUD', 'SEK', 'NOK', 'DKK'].indexOf(moneda);
    if (indice < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return new Response('Parámetros no válidos', { status: 400 });
    const factor = 1 + indice / 10;
    const { tasaOficial, tasaPublica, tasaEspecial } = bccUsd[0] ?? { tasaOficial: 0, tasaPublica: 0, tasaEspecial: 0 };
    return json([{ fecha, tasaOficial: tasaOficial * factor, tasaPublica: tasaPublica * factor, tasaEspecial: tasaEspecial * factor }]);
  }
  // /efemerides/{es|en}/MM/DD: mismo cuerpo de ejemplo para cualquier día (datos inventados).
  const efemerides = /^\/efemerides\/(es|en)\/\d{2}\/\d{2}$/.exec(url.pathname);
  if (efemerides) return json(efemerides[1] === 'es' ? wikipediaEs : wikipediaEn);
  return null;
}
