import feedCuba from '../../../../pruebas/fixtures/noticias/ejemplo-cuba.rss.xml';
import feedDeportes from '../../../../pruebas/fixtures/noticias/ejemplo-deportes.atom.xml';
import feedJson from '../../../../pruebas/fixtures/noticias/ejemplo.feed.json';
import { fixtureColector } from '../colectores/fixtures.js';

/**
 * Host de ejemplo para probar el pipeline completo SIN red: en MODO local las
 * URLs de `fixtures.maninhood.test` (dominio reservado .test, nunca resuelve)
 * se sirven desde pruebas/fixtures/noticias. Los titulares son inventados y las
 * ediciones que los incluyen salen marcadas como datos de prueba.
 */
export const HOST_FIXTURES = 'fixtures.maninhood.test';

const feeds: Record<string, { texto: string; tipo: string }> = {
  '/cuba.xml': { texto: feedCuba, tipo: 'application/rss+xml' },
  '/deportes.xml': { texto: feedDeportes, tipo: 'application/atom+xml' },
  '/feed.json': { texto: JSON.stringify(feedJson), tipo: 'application/feed+json' },
};

/** Sustituye {{hace:N}} (RFC 822) y {{hace-iso:N}} por «hace N horas» respecto a `ahora`. */
export function fechasRelativas(texto: string, ahora: Date): string {
  return texto.replace(/\{\{hace(-iso)?:(\d+)\}\}/g, (_, iso: string | undefined, horas: string) => {
    const fecha = new Date(ahora.getTime() - Number(horas) * 3_600_000);
    return iso ? fecha.toISOString() : fecha.toUTCString();
  });
}

/** fetch que atiende el host de fixtures y delega el resto en `siguiente`. */
export function fetchConFixtures(siguiente: typeof fetch, ahora: () => Date): typeof fetch {
  return async (entrada, init) => {
    const url = new URL(entrada instanceof Request ? entrada.url : String(entrada));
    if (url.hostname !== HOST_FIXTURES) return siguiente(entrada, init);
    if (url.pathname === '/robots.txt') return new Response('User-agent: *\nAllow: /\n', { headers: { 'Content-Type': 'text/plain' } });
    const feed = feeds[url.pathname];
    if (!feed) return fixtureColector(url, ahora()) ?? new Response('No encontrado', { status: 404 });
    return new Response(fechasRelativas(feed.texto, ahora()), { headers: { 'Content-Type': feed.tipo } });
  };
}
