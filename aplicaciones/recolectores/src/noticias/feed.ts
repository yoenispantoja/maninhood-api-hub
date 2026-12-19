import { decodificarEntidades, textoPlano } from './texto.js';

/**
 * Analizador mínimo de RSS 2.0, Atom 1.0 y JSON Feed 1.x, sin dependencias.
 * No es un analizador XML general: extrae solo los campos que usa el motor.
 * Rechaza DOCTYPE/ENTITY (ni XXE ni «billion laughs»): las entidades propias no
 * se expanden nunca. Todo lo extraído sigue siendo texto no confiable.
 */

export interface ElementoFeed {
  titulo: string;
  enlace: string | null;
  descripcion: string;
  fecha: string | null;
  categorias: string[];
  imagen: string | null;
}

export interface Feed {
  formato: 'rss' | 'atom' | 'jsonfeed';
  idioma: string | null;
  elementos: ElementoFeed[];
}

export class ErrorFeed extends Error {
  override name = 'ErrorFeed';
}

const MAX_ELEMENTOS = 200;

const escaparRegex = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Contenido de la primera etiqueta `nombre` (admite prefijos como dc:date). */
function etiqueta(xml: string, nombre: string): string | null {
  const n = escaparRegex(nombre);
  const m = new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}\\s*>`, 'i').exec(xml);
  return m?.[1] ?? null;
}

function todas(xml: string, nombre: string): string[] {
  const n = escaparRegex(nombre);
  return [...xml.matchAll(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}\\s*>`, 'gi'))].map((m) => m[1] ?? '');
}

/** Atributos de las etiquetas vacías o de apertura `nombre`. */
function atributos(xml: string, nombre: string): Record<string, string>[] {
  const n = escaparRegex(nombre);
  return [...xml.matchAll(new RegExp(`<${n}\\b([^>]*?)/?>`, 'gi'))].map((m) =>
    Object.fromEntries([...(m[1] ?? '').matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)].map((a) => [a[1]?.toLowerCase() ?? '', decodificarEntidades(a[3] ?? a[4] ?? '')])),
  );
}

const limpio = (valor: string | null) => (valor === null ? '' : textoPlano(valor));

function imagenDe(xml: string): string | null {
  for (const nombre of ['media:content', 'media:thumbnail', 'enclosure']) {
    for (const a of atributos(xml, nombre)) {
      const tipo = a['type'] ?? a['medium'] ?? '';
      if (a['url'] && (nombre === 'media:thumbnail' || /^image/.test(tipo) || tipo === 'image')) return a['url'];
    }
  }
  return null;
}

function analizarRss(xml: string): Feed {
  const canal = etiqueta(xml, 'channel') ?? xml;
  const elementos = todas(canal, 'item').slice(0, MAX_ELEMENTOS).map((item) => ({
    titulo: limpio(etiqueta(item, 'title')),
    enlace: limpio(etiqueta(item, 'link')) || (/^https?:/.test(limpio(etiqueta(item, 'guid'))) ? limpio(etiqueta(item, 'guid')) : null),
    // Solo la descripción del feed, nunca content:encoded (artículo completo).
    descripcion: limpio(etiqueta(item, 'description')),
    fecha: limpio(etiqueta(item, 'pubDate') ?? etiqueta(item, 'dc:date') ?? etiqueta(item, 'published') ?? etiqueta(item, 'updated')) || null,
    categorias: todas(item, 'category').map(limpio).filter(Boolean),
    imagen: imagenDe(item),
  }));
  return { formato: 'rss', idioma: limpio(etiqueta(canal.replace(/<item[\s\S]*$/i, ''), 'language')) || null, elementos };
}

function analizarAtom(xml: string): Feed {
  const raiz = /<feed\b([^>]*)>/i.exec(xml)?.[1] ?? '';
  const idioma = /xml:lang\s*=\s*["']([^"']+)["']/i.exec(raiz)?.[1] ?? null;
  const elementos = todas(xml, 'entry').slice(0, MAX_ELEMENTOS).map((entrada) => {
    const enlaces = atributos(entrada, 'link');
    const alternativo = enlaces.find((a) => !a['rel'] || a['rel'] === 'alternate') ?? null;
    return {
      titulo: limpio(etiqueta(entrada, 'title')),
      enlace: alternativo?.['href'] ?? null,
      descripcion: limpio(etiqueta(entrada, 'summary')),
      fecha: limpio(etiqueta(entrada, 'published') ?? etiqueta(entrada, 'updated')) || null,
      categorias: atributos(entrada, 'category').map((a) => a['term'] ?? a['label'] ?? '').filter(Boolean),
      imagen: imagenDe(entrada) ?? enlaces.find((a) => a['rel'] === 'enclosure' && /^image/.test(a['type'] ?? ''))?.['href'] ?? null,
    };
  });
  return { formato: 'atom', idioma, elementos };
}

function analizarJsonFeed(texto: string): Feed {
  let doc: unknown;
  try {
    doc = JSON.parse(texto);
  } catch {
    throw new ErrorFeed('JSON Feed no válido');
  }
  const obj = doc as { version?: unknown; language?: unknown; items?: unknown };
  if (typeof obj.version !== 'string' || !obj.version.startsWith('https://jsonfeed.org/version/') || !Array.isArray(obj.items)) {
    throw new ErrorFeed('No es un JSON Feed');
  }
  const texto_ = (v: unknown) => (typeof v === 'string' ? textoPlano(v) : '');
  return {
    formato: 'jsonfeed',
    idioma: typeof obj.language === 'string' ? obj.language : null,
    elementos: obj.items.slice(0, MAX_ELEMENTOS).map((bruto) => {
      const i = (bruto ?? {}) as Record<string, unknown>;
      return {
        titulo: texto_(i['title']),
        enlace: typeof i['url'] === 'string' ? i['url'] : null,
        descripcion: texto_(i['summary']) || texto_(i['content_text']).slice(0, 600),
        fecha: typeof i['date_published'] === 'string' ? i['date_published'] : typeof i['date_modified'] === 'string' ? i['date_modified'] : null,
        categorias: Array.isArray(i['tags']) ? i['tags'].filter((t): t is string => typeof t === 'string') : [],
        imagen: typeof i['image'] === 'string' ? i['image'] : typeof i['banner_image'] === 'string' ? i['banner_image'] : null,
      };
    }),
  };
}

export function analizarFeed(texto: string, formato: 'auto' | 'rss' | 'atom' | 'jsonfeed' = 'auto'): Feed {
  const inicio = texto.trimStart().slice(0, 1);
  if (formato === 'jsonfeed' || (formato === 'auto' && inicio === '{')) return analizarJsonFeed(texto);
  if (/<!DOCTYPE|<!ENTITY/i.test(texto)) throw new ErrorFeed('El feed declara DOCTYPE/ENTITY: rechazado por seguridad');
  if (formato === 'atom' || (formato === 'auto' && /<feed\b[^>]*xmlns\s*=\s*["']http:\/\/www\.w3\.org\/2005\/Atom/i.test(texto))) {
    const feed = analizarAtom(texto);
    if (!/<\/feed\s*>/i.test(texto)) throw new ErrorFeed('Atom incompleto (falta </feed>)');
    return feed;
  }
  if (formato === 'rss' || (formato === 'auto' && /<rss\b|<rdf:RDF\b/i.test(texto))) {
    if (!/<\/(rss|rdf:RDF)\s*>/i.test(texto)) throw new ErrorFeed('RSS incompleto (falta el cierre)');
    return analizarRss(texto);
  }
  throw new ErrorFeed('Formato de feed no reconocido');
}
