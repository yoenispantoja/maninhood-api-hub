import { decodificarEntidades } from '../noticias/texto.js';

/**
 * Analizador de HTML de terceros, lineal y con topes. No es un navegador: arma
 * un árbol plano (una lista de elementos en orden de documento) de una sola
 * pasada con `indexOf`, sin expresiones regulares con retroceso ni recursión.
 * Todo lo leído es texto no confiable: se extrae con `textoDe` y nunca se
 * interpreta. Si el documento supera algún tope se rechaza entero.
 *
 * Los topes existen por el plan Free (10 ms de CPU por invocación): un HTML
 * hostil o enorme debe fallar rápido, no agotar la CPU.
 */

export class ErrorHtml extends Error {
  override name = 'ErrorHtml';
}

const MAX_ELEMENTOS = 25_000;
const MAX_PROFUNDIDAD = 128;
const MAX_ETIQUETA = 4000;
const MAX_ATRIBUTOS = 24;
/** Cierres que se buscan hacia arriba antes de ignorar una etiqueta de cierre huérfana. */
const BUSQUEDA_CIERRE = 8;

const VACIOS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
/** Su contenido es texto crudo: se salta hasta el cierre sin analizarlo. */
const CRUDOS = ['script', 'style', 'textarea', 'title', 'noscript', 'template'];
/** Solo se conservan los atributos que usan los extractores (el resto ahorra CPU y memoria). */
const ATRIBUTOS_UTILES = new Set(['class', 'id', 'href', 'datetime', 'content', 'rel', 'itemprop', 'name']);

export interface Elemento {
  etiqueta: string;
  atributos: Record<string, string> | null;
  /** Índice del padre (-1 en la raíz). */
  padre: number;
  /** Orden de apertura y de cierre: los descendientes tienen `ini` dentro de [ini, fin). */
  ini: number;
  fin: number;
}

export interface Documento {
  elementos: Elemento[];
  /** Textos en orden de documento; `pos` los sitúa respecto a las aperturas y cierres. */
  textos: { pos: number; s: string }[];
}

const esEspacio = (c: number) => c === 32 || c === 9 || c === 10 || c === 13 || c === 12;
const esLetra = (c: number) => (c >= 97 && c <= 122) || (c >= 65 && c <= 90);

/** Atributos de una apertura. `fin` es el índice del «>» que la cierra. */
function leerEtiqueta(html: string, desde: number): { nombre: string; atributos: Record<string, string> | null; autocierre: boolean; fin: number } | null {
  const n = html.length;
  let j = desde;
  while (j < n && !esEspacio(html.charCodeAt(j)) && html.charCodeAt(j) !== 62 && html.charCodeAt(j) !== 47) j++;
  const nombre = html.slice(desde, j).toLowerCase();
  let atributos: Record<string, string> | null = null;
  let cuenta = 0;
  let autocierre = false;
  for (;;) {
    while (j < n && (esEspacio(html.charCodeAt(j)) || html.charCodeAt(j) === 47)) {
      if (html.charCodeAt(j) === 47) autocierre = true;
      else autocierre = false;
      j++;
    }
    if (j >= n || j - desde > MAX_ETIQUETA) return null;
    if (html.charCodeAt(j) === 62) return { nombre, atributos, autocierre, fin: j };
    autocierre = false;
    const inicioNombre = j;
    while (j < n) {
      const c = html.charCodeAt(j);
      if (esEspacio(c) || c === 61 || c === 62 || c === 47) break;
      j++;
    }
    const clave = html.slice(inicioNombre, j).toLowerCase();
    while (j < n && esEspacio(html.charCodeAt(j))) j++;
    let valor = '';
    if (html.charCodeAt(j) === 61) {
      j++;
      while (j < n && esEspacio(html.charCodeAt(j))) j++;
      const comilla = html.charCodeAt(j);
      if (comilla === 34 || comilla === 39) {
        const cierre = html.indexOf(html[j] as string, j + 1);
        if (cierre === -1 || cierre - desde > MAX_ETIQUETA) return null;
        valor = html.slice(j + 1, cierre);
        j = cierre + 1;
      } else {
        const inicioValor = j;
        while (j < n && !esEspacio(html.charCodeAt(j)) && html.charCodeAt(j) !== 62) j++;
        valor = html.slice(inicioValor, j);
      }
    }
    if (clave && (ATRIBUTOS_UTILES.has(clave) || clave.startsWith('data-'))) {
      if (++cuenta > MAX_ATRIBUTOS) return null;
      (atributos ??= {})[clave] ??= valor;
    }
  }
}

export function analizarHtml(html: string): Documento {
  const n = html.length;
  const elementos: Elemento[] = [];
  const textos: { pos: number; s: string }[] = [];
  const pila: number[] = [];
  let orden = 0;
  let i = 0;

  const cerrar = (indice: number) => {
    const el = elementos[indice] as Elemento;
    el.fin = ++orden;
  };

  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt === -1) {
      textos.push({ pos: orden, s: html.slice(i) });
      break;
    }
    if (lt > i) textos.push({ pos: orden, s: html.slice(i, lt) });
    const c = html.charCodeAt(lt + 1);
    if (c === 33) {
      // Comentario, DOCTYPE o CDATA: se saltan hasta su cierre.
      const fin = html.startsWith('<!--', lt) ? html.indexOf('-->', lt + 4) : html.indexOf('>', lt + 2);
      if (fin === -1) break;
      i = fin + (html.startsWith('<!--', lt) ? 3 : 1);
    } else if (c === 63) {
      const fin = html.indexOf('>', lt + 2);
      if (fin === -1) break;
      i = fin + 1;
    } else if (c === 47) {
      const fin = html.indexOf('>', lt + 2);
      if (fin === -1) break;
      const nombre = html.slice(lt + 2, fin).trim().toLowerCase();
      // Busca el apertura correspondiente unos niveles hacia arriba; si no está, se ignora.
      for (let k = pila.length - 1, saltos = 0; k >= 0 && saltos < BUSQUEDA_CIERRE; k--, saltos++) {
        if ((elementos[pila[k] as number] as Elemento).etiqueta === nombre) {
          while (pila.length > k) cerrar(pila.pop() as number);
          break;
        }
      }
      i = fin + 1;
    } else if (esLetra(c)) {
      const etiqueta = leerEtiqueta(html, lt + 1);
      if (!etiqueta) {
        // Etiqueta rota o desmesurada: se trata como texto y se sigue.
        textos.push({ pos: orden, s: '<' });
        i = lt + 1;
        continue;
      }
      if (elementos.length >= MAX_ELEMENTOS) throw new ErrorHtml('Documento demasiado complejo');
      const indice = elementos.length;
      elementos.push({ etiqueta: etiqueta.nombre, atributos: etiqueta.atributos, padre: pila.length ? (pila[pila.length - 1] as number) : -1, ini: ++orden, fin: 0 });
      i = etiqueta.fin + 1;
      if (VACIOS.has(etiqueta.nombre) || etiqueta.autocierre) {
        cerrar(indice);
      } else if (CRUDOS.includes(etiqueta.nombre)) {
        const minuscula = html.indexOf(`</${etiqueta.nombre}`, i);
        const mayuscula = html.indexOf(`</${etiqueta.nombre.toUpperCase()}`, i);
        const hasta = minuscula === -1 ? mayuscula : mayuscula === -1 ? minuscula : Math.min(minuscula, mayuscula);
        if (hasta === -1) {
          cerrar(indice);
          break;
        }
        const finCierre = html.indexOf('>', hasta);
        cerrar(indice);
        i = finCierre === -1 ? n : finCierre + 1;
      } else {
        if (pila.length >= MAX_PROFUNDIDAD) throw new ErrorHtml('Documento demasiado anidado');
        pila.push(indice);
      }
    } else {
      textos.push({ pos: orden, s: '<' });
      i = lt + 1;
    }
  }
  while (pila.length) cerrar(pila.pop() as number);
  return { elementos, textos };
}

/** Índice del primer texto con `pos >= valor` (los textos están ordenados por `pos`). */
function primerTexto(doc: Documento, valor: number): number {
  let lo = 0;
  let hi = doc.textos.length;
  while (lo < hi) {
    const medio = (lo + hi) >> 1;
    if ((doc.textos[medio] as { pos: number }).pos < valor) lo = medio + 1;
    else hi = medio;
  }
  return lo;
}

/** Texto de un elemento: sin etiquetas, con entidades decodificadas y espacios colapsados. */
export function textoDe(doc: Documento, indice: number, maximo = 2000): string {
  const el = doc.elementos[indice];
  if (!el) return '';
  let salida = '';
  for (let k = primerTexto(doc, el.ini); k < doc.textos.length; k++) {
    const t = doc.textos[k] as { pos: number; s: string };
    if (t.pos >= el.fin) break;
    salida += `${t.s} `;
    if (salida.length > maximo * 2) break;
  }
  return decodificarEntidades(salida).replace(/\s+/g, ' ').trim().slice(0, maximo);
}

export const tieneClase = (el: Elemento, clase: string): boolean => {
  const valor = el.atributos?.['class'];
  if (!valor) return false;
  for (const parte of valor.split(' ')) if (parte === clase) return true;
  return false;
};

/** Descendientes de `raiz` (o todo el documento) en orden de documento. */
export function* descendientes(doc: Documento, raiz = -1): Generator<number> {
  const inicio = raiz + 1;
  const limite = raiz === -1 ? Infinity : (doc.elementos[raiz] as Elemento).fin;
  for (let k = inicio; k < doc.elementos.length; k++) {
    if ((doc.elementos[k] as Elemento).ini >= limite) return;
    yield k;
  }
}

/** Elementos con la etiqueta y/o clase indicadas, dentro de `raiz`. */
export function buscar(doc: Documento, filtro: { etiqueta?: string; clase?: string; atributo?: string }, raiz = -1): number[] {
  const encontrados: number[] = [];
  for (const k of descendientes(doc, raiz)) {
    const el = doc.elementos[k] as Elemento;
    if (filtro.etiqueta && el.etiqueta !== filtro.etiqueta) continue;
    if (filtro.clase && !tieneClase(el, filtro.clase)) continue;
    if (filtro.atributo && el.atributos?.[filtro.atributo] === undefined) continue;
    encontrados.push(k);
  }
  return encontrados;
}

/** Hijos directos de un elemento (opcionalmente solo de una etiqueta). */
export function hijos(doc: Documento, padre: number, etiqueta?: string): number[] {
  const resultado: number[] = [];
  for (const k of descendientes(doc, padre)) {
    const el = doc.elementos[k] as Elemento;
    if (el.padre === padre && (!etiqueta || el.etiqueta === etiqueta)) resultado.push(k);
  }
  return resultado;
}

export const atributo = (doc: Documento, indice: number, nombre: string): string | null => {
  const valor = doc.elementos[indice]?.atributos?.[nombre];
  return valor === undefined ? null : decodificarEntidades(valor);
};
