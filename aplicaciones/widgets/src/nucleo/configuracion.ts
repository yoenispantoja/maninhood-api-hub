/**
 * Configuración y validación de atributos (08-WIDGETS). Todo valor del
 * integrador pasa por una lista permitida: nada de HTML, URLs ni CSS libres.
 */

// Sustituida en el build (scripts/construir.ts); nunca la aporta el integrador.
declare const URL_API: string;
export const urlApi = (): string => URL_API;

import { tipos, type TipoWidget } from './tipos.js';

export { tipos, type TipoWidget };
export type Tema = 'claro' | 'oscuro' | 'automatico';
export type Distribucion = 'tarjeta' | 'compacto' | 'cintillo';

export interface Configuracion {
  tipo: TipoWidget;
  clavePublica: string;
  tema: Tema;
  color: string;
  distribucion: Distribucion;
  ancho: string;
  mostrarTitulo: boolean;
  intervaloSegundos: number;
  filtros: Record<string, string>;
}

export const COLOR_POR_DEFECTO = '#0B7A70';
const ANCHO = /^(100%|auto|([2-7]\d{2}|800)px)$/;

/** Contraste WCAG del texto blanco sobre el color de acento. */
function contrasteConBlanco(hex: string): number {
  const canal = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminancia = 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5);
  return 1.05 / (luminancia + 0.05);
}

export class ErrorConfiguracion extends Error {}

export function leerConfiguracion(elemento: Element): Configuracion {
  const atributo = (nombre: string) => elemento.getAttribute(nombre)?.trim() ?? null;
  const tipo = atributo('tipo');
  if (!tipo || !(tipo in tipos)) throw new ErrorConfiguracion('Tipo de widget no admitido.');
  const definicion = tipos[tipo as TipoWidget];

  const clave = atributo('clave-publica');
  // Una clave privada en HTML queda expuesta a cualquiera: se rechaza sin usarla.
  if (clave?.startsWith('mhhub_live_')) throw new ErrorConfiguracion('Nunca uses una clave privada en un widget. Usa una clave pública.');
  if (clave && !/^mhhub_pub_[A-Za-z0-9_-]{32,43}$/.test(clave)) throw new ErrorConfiguracion('La clave pública no tiene un formato válido.');
  if (!clave) throw new ErrorConfiguracion('Falta el atributo clave-publica.');

  const color = atributo('color');
  const tema = atributo('tema');
  const distribucion = atributo('distribucion');
  const ancho = atributo('ancho');
  const segundos = Number(atributo('actualizacion'));

  const filtros: Record<string, string> = {};
  for (const [nombre, patron] of Object.entries(definicion.filtros)) {
    const valor = atributo(nombre);
    if (valor !== null && patron.test(valor)) filtros[definicion.parametros?.[nombre] ?? nombre] = valor;
  }
  for (const [nombre, valor] of Object.entries(definicion.porDefecto?.(distribucion ?? 'tarjeta') ?? {})) filtros[nombre] ??= valor;
  // Las efemérides necesitan día y mes: sin ambos se muestran las de hoy (fecha del navegador).
  if (tipo === 'efemerides' && (!filtros['dia'] || !filtros['mes'])) {
    const hoy = new Date();
    filtros['dia'] = String(hoy.getDate());
    filtros['mes'] = String(hoy.getMonth() + 1);
  }

  return {
    tipo: tipo as TipoWidget,
    clavePublica: clave,
    tema: tema === 'oscuro' || tema === 'automatico' ? tema : 'claro',
    // Colores que no permitirían leer texto blanco se sustituyen por el de la marca.
    color: color && /^#[0-9a-fA-F]{6}$/.test(color) && contrasteConBlanco(color) >= 4.5 ? color : COLOR_POR_DEFECTO,
    distribucion: distribucion === 'compacto' || distribucion === 'cintillo' ? distribucion : 'tarjeta',
    ancho: ancho && ANCHO.test(ancho) ? ancho : '100%',
    mostrarTitulo: atributo('mostrar-titulo') !== 'false',
    intervaloSegundos: Number.isFinite(segundos) && segundos > 0 ? Math.max(segundos, definicion.intervaloMinimo) : definicion.intervaloPorDefecto,
    filtros,
  };
}
