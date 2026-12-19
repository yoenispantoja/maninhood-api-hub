/**
 * Limpieza de texto de feeds (no confiable): sin HTML, entidades decodificadas,
 * espacios colapsados y longitud acotada. Nunca se interpreta como marcado.
 */

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', laquo: '«', raquo: '»', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', iexcl: '¡', iquest: '¿' };

export function decodificarEntidades(texto: string): string {
  return texto.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (entera, cuerpo: string) => {
    if (cuerpo[0] === '#') {
      const codigo = cuerpo[1] === 'x' || cuerpo[1] === 'X' ? Number.parseInt(cuerpo.slice(2), 16) : Number(cuerpo.slice(1));
      return codigo > 0 && codigo <= 0x10ffff && !(codigo >= 0xd800 && codigo <= 0xdfff) ? String.fromCodePoint(codigo) : '';
    }
    return ENTIDADES[cuerpo.toLowerCase()] ?? entera;
  });
}

/** Quita CDATA, comentarios, scripts/estilos y etiquetas; decodifica y colapsa espacios. */
export function textoPlano(html: string): string {
  const sinBloques = html
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|iframe|noscript)\b[\s\S]*?<\/\1\s*>/gi, ' ');
  // Dos pasadas: el contenido puede venir con el HTML escapado (&lt;p&gt;).
  const quitar = (t: string) => t.replace(/<[^>]*>/g, ' ');
  return quitar(decodificarEntidades(quitar(decodificarEntidades(quitar(sinBloques)))))
    // eslint-disable-next-line no-control-regex -- se eliminan a propósito los caracteres de control
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Recorta en el último espacio antes del límite y añade «…» si hizo falta. */
export function recortar(texto: string, maximo: number): string {
  if (texto.length <= maximo) return texto;
  const corte = texto.slice(0, maximo - 1); // deja sitio a «…»: el resultado nunca supera el máximo
  const espacio = corte.lastIndexOf(' ');
  return `${(espacio > maximo * 0.5 ? corte.slice(0, espacio) : corte).replace(/[\s,;:.–-]+$/, '')}…`;
}

/** Minúsculas, sin tildes ni signos: base de reglas y de comparación de titulares. */
export function plano(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const PARAMETROS_SEGUIMIENTO = /^(utm_[a-z]+|fbclid|gclid|mc_cid|mc_eid|ref|ref_src|cmpid|ocid|igshid|_ga)$/i;

/**
 * Enlace canónico: solo http(s), host en minúsculas, sin fragmento, sin
 * parámetros de seguimiento y sin barra final redundante. Null si no es seguro.
 */
export function enlaceCanonico(texto: string, exigirHttps = true): string | null {
  let url: URL;
  try {
    url = new URL(texto.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && (exigirHttps || url.protocol !== 'http:')) return null;
  if (url.username || url.password) return null;
  url.hash = '';
  for (const clave of [...url.searchParams.keys()]) if (PARAMETROS_SEGUIMIENTO.test(clave)) url.searchParams.delete(clave);
  url.searchParams.sort();
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, '');
  return url.toString();
}

/** Identificador estable: primeros 16 hex del SHA-256 del enlace canónico (como Chismecitos). */
export async function idNoticia(enlace: string): Promise<string> {
  const resumen = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(enlace));
  return [...new Uint8Array(resumen).slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
