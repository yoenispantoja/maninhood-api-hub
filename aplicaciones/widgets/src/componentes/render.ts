import type { Respuesta } from '../nucleo/cliente.js';
import type { TipoWidget } from '../nucleo/configuracion.js';

/**
 * Render seguro: todo texto procedente de la API entra con textContent y los
 * enlaces solo se aceptan si son https (T17). Nunca innerHTML con datos.
 */

export function nodo<K extends keyof HTMLElementTagNameMap>(etiqueta: K, texto?: string, clase?: string): HTMLElementTagNameMap[K] {
  const elemento = document.createElement(etiqueta);
  if (texto !== undefined) elemento.textContent = texto;
  if (clase) elemento.className = clase;
  return elemento;
}

export function enlaceSeguro(texto: string, url: string): HTMLElement {
  try {
    if (new URL(url).protocol === 'https:') {
      const a = nodo('a', texto);
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      return a;
    }
  } catch {
    /* URL no válida: se muestra solo el texto */
  }
  return nodo('span', texto);
}

/** Hora local de una zona a partir del desplazamiento recibido de la API. */
export function horaConDesplazamiento(ahoraMs: number, desplazamiento: string): string {
  const signo = desplazamiento.startsWith('-') ? -1 : 1;
  const [h = '0', m = '0'] = desplazamiento.slice(1).split(':');
  const local = new Date(ahoraMs + signo * (Number(h) * 60 + Number(m)) * 60_000);
  return [local.getUTCHours(), local.getUTCMinutes(), local.getUTCSeconds()].map((v) => String(v).padStart(2, '0')).join(':');
}

const NOMBRES_TASA: Record<string, string> = { publica: 'pública' };

const texto = (valor: unknown) => (typeof valor === 'string' || typeof valor === 'number' ? String(valor) : '');

/** Una línea por efeméride, como la portada de Wikipedia: «AÑO — qué pasó», enlazado a su artículo si lo tiene. */
function efemeride(anio: string, descripcion: string, enlace: string): (HTMLElement | string)[] {
  return [nodo('span', anio, 'valor'), ' — ', enlaceSeguro(descripcion, enlace)];
}

export const lugarDe = (dato: Record<string, unknown>) => texto(dato['ciudad']) || texto(dato['nombre']) || texto(dato['zona']).replaceAll('_', ' ');

/** El tic actualiza solo estos textos (`data-desplazamiento`): repintar todo reiniciaría el cintillo y quitaría el foco. */
export function reloj(desplazamiento: string, ahoraMs: number): HTMLSpanElement {
  const hora = nodo('span', horaConDesplazamiento(ahoraMs, desplazamiento), 'valor');
  hora.dataset['desplazamiento'] = desplazamiento;
  return hora;
}

export const parDeDivisas = (dato: Record<string, unknown>) =>
  `${texto(dato['base'])} → ${texto(dato['moneda'])}${dato['tipo'] ? ` (${NOMBRES_TASA[texto(dato['tipo'])] ?? texto(dato['tipo'])})` : ''}`;

/** Lista de elementos según el tipo. Para la hora, `ahoraMs` permite el tic local. */
export function listar(tipo: TipoWidget, respuesta: Respuesta, ahoraMs: number): HTMLUListElement {
  const lista = nodo('ul');
  for (const dato of respuesta.datos) {
    const fila = nodo('li');
    if (tipo === 'hora') {
      fila.append(nodo('span', lugarDe(dato)), reloj(texto(dato['desplazamientoUtc']), ahoraMs));
    } else if (tipo === 'divisas') {
      fila.append(nodo('span', parDeDivisas(dato)), nodo('span', texto(dato['tasa']), 'valor'));
    } else {
      fila.append(...efemeride(texto(dato['anio']), texto(dato['descripcion']) || texto(dato['titulo']), texto(dato['enlace'])));
    }
    lista.append(fila);
  }
  return lista;
}
