import { asciiMinusculas, decodificarEntidades, textoPlano } from './texto.js';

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

/**
 * Elementos analizados por feed. El motor conserva 16 por fuente (los más recientes
 * de las últimas 48 h) y los feeds listan primero lo nuevo: analizar más solo gasta CPU.
 */
const MAX_ELEMENTOS = 60;

/** Máximo de etiquetas que se examinan por búsqueda: acota la CPU con feeds hostiles. */
const MAX_ETIQUETAS = 400;
const MAX_ATRIBUTOS_TAG = 2000;
/** Un elemento (item/entry) mayor se descarta: el motor solo usa titular, enlace y un extracto. */
export const MAX_BYTES_ELEMENTO = 65_536;

/**
 * Exploración con indexOf sobre una copia en minúsculas ASCII (misma longitud):
 * coste lineal incluso con etiquetas sin cerrar. La copia se calcula una sola vez
 * por documento y se recorta en paralelo al original (`Texto`), así no se vuelve
 * a convertir cada elemento.
 */
interface Texto {
  o: string;
  b: string;
}
const texto = (o: string): Texto => ({ o, b: asciiMinusculas(o) });
const trozo = (t: Texto, i: number, j?: number): Texto => ({ o: t.o.slice(i, j), b: t.b.slice(i, j) });

interface Etiqueta {
  /** Atributos en bruto de la apertura. */
  atributos: string;
  /** Contenido entre apertura y cierre; null si es vacía (`/>`). */
  contenido: Texto | null;
}

function* explorar(t: Texto, nombre: string, conContenido: boolean): Generator<Etiqueta> {
  const abre = `<${nombre}`;
  const cierra = `</${nombre}`;
  let desde = 0;
  for (let n = 0; n < MAX_ETIQUETAS; n++) {
    const i = t.b.indexOf(abre, desde);
    if (i === -1) return;
    const siguiente = t.b.charCodeAt(i + abre.length);
    // Nombre exacto: <item> o <item …>, no <itemized>.
    if (!(siguiente === 62 || siguiente === 47 || siguiente === 32 || siguiente === 9 || siguiente === 10 || siguiente === 13)) {
      desde = i + abre.length;
      continue;
    }
    const finApertura = t.b.indexOf('>', i + abre.length);
    if (finApertura === -1) return;
    const vacia = t.b.charCodeAt(finApertura - 1) === 47;
    const atributos = t.o.slice(i + abre.length, Math.min(vacia ? finApertura - 1 : finApertura, i + abre.length + MAX_ATRIBUTOS_TAG));
    if (vacia || !conContenido) {
      yield { atributos, contenido: null };
      desde = finApertura + 1;
      continue;
    }
    const c = t.b.indexOf(cierra, finApertura + 1);
    if (c === -1) return; // sin cierre: no hay más elementos completos
    yield { atributos, contenido: trozo(t, finApertura + 1, c) };
    desde = c + cierra.length;
  }
}

/** Contenido de la primera etiqueta `nombre` (admite prefijos como dc:date). */
function etiquetaT(t: Texto, nombre: string): Texto | null {
  for (const e of explorar(t, nombre, true)) if (e.contenido !== null) return e.contenido;
  return null;
}
const etiqueta = (t: Texto, nombre: string): string | null => etiquetaT(t, nombre)?.o ?? null;

function todas(t: Texto, nombre: string, maximoBytes = Infinity): Texto[] {
  const resultado: Texto[] = [];
  for (const e of explorar(t, nombre, true)) if (e.contenido !== null && e.contenido.o.length <= maximoBytes) resultado.push(e.contenido);
  return resultado;
}

/** Atributos de las etiquetas vacías o de apertura `nombre`. */
function atributos(t: Texto, nombre: string): Record<string, string>[] {
  return [...explorar(t, nombre, false)].map((e) =>
    Object.fromEntries([...e.atributos.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)].map((a) => [a[1]?.toLowerCase() ?? '', decodificarEntidades(a[3] ?? a[4] ?? '')])),
  );
}

const limpio = (valor: string | null) => (valor === null ? '' : textoPlano(valor));

function imagenDe(xml: Texto): string | null {
  for (const nombre of ['media:content', 'media:thumbnail', 'enclosure']) {
    for (const a of atributos(xml, nombre)) {
      const tipo = a['type'] ?? a['medium'] ?? '';
      if (a['url'] && (nombre === 'media:thumbnail' || /^image/.test(tipo) || tipo === 'image')) return a['url'];
    }
  }
  return null;
}

function analizarRss(xml: Texto): Feed {
  const canal = etiquetaT(xml, 'channel') ?? xml;
  const elementos = todas(canal, 'item', MAX_BYTES_ELEMENTO).slice(0, MAX_ELEMENTOS).map((item) => {
    const guid = limpio(etiqueta(item, 'guid'));
    return {
      titulo: limpio(etiqueta(item, 'title')),
      enlace: limpio(etiqueta(item, 'link')) || (/^https?:/.test(guid) ? guid : null),
      // Solo la descripción del feed, nunca content:encoded (artículo completo).
      descripcion: limpio(etiqueta(item, 'description')),
      fecha: limpio(etiqueta(item, 'pubdate') ?? etiqueta(item, 'dc:date') ?? etiqueta(item, 'published') ?? etiqueta(item, 'updated')) || null,
      categorias: todas(item, 'category').map((c) => limpio(c.o)).filter(Boolean),
      imagen: imagenDe(item),
    };
  });
  const primerItem = canal.b.indexOf('<item');
  return { formato: 'rss', idioma: limpio(etiqueta(primerItem === -1 ? canal : trozo(canal, 0, primerItem), 'language')) || null, elementos };
}

function analizarAtom(xml: Texto): Feed {
  const raiz = [...explorar(trozo(xml, 0, 4096), 'feed', false)][0]?.atributos ?? '';
  const idioma = /xml:lang\s*=\s*["']([^"']+)["']/i.exec(raiz)?.[1] ?? null;
  const elementos = todas(xml, 'entry', MAX_BYTES_ELEMENTO).slice(0, MAX_ELEMENTOS).map((entrada) => {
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

export function analizarFeed(bruto: string, formato: 'auto' | 'rss' | 'atom' | 'jsonfeed' = 'auto'): Feed {
  const inicio = bruto.trimStart().slice(0, 1);
  if (formato === 'jsonfeed' || (formato === 'auto' && inicio === '{')) return analizarJsonFeed(bruto);
  const t = texto(bruto);
  if (t.b.includes('<!doctype') || t.b.includes('<!entity')) throw new ErrorFeed('El feed declara DOCTYPE/ENTITY: rechazado por seguridad');
  const raizAtom = [...explorar(trozo(t, 0, 4096), 'feed', false)][0]?.atributos ?? '';
  if (formato === 'atom' || (formato === 'auto' && /xmlns\s*=\s*["']http:\/\/www\.w3\.org\/2005\/atom/i.test(raizAtom))) {
    if (!t.b.includes('</feed')) throw new ErrorFeed('Atom incompleto (falta </feed>)');
    return analizarAtom(t);
  }
  const cabecera = t.b.slice(0, 4096);
  if (formato === 'rss' || (formato === 'auto' && (cabecera.includes('<rss') || cabecera.includes('<rdf:rdf')))) {
    if (!t.b.includes('</rss') && !t.b.includes('</rdf:rdf')) throw new ErrorFeed('RSS incompleto (falta el cierre)');
    return analizarRss(t);
  }
  throw new ErrorFeed('Formato de feed no reconocido');
}
