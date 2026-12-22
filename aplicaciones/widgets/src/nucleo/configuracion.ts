/**
 * Configuración y validación de atributos (08-WIDGETS). Todo valor del
 * integrador pasa por una lista permitida: nada de HTML, URLs ni CSS libres.
 */

// Sustituida en el build (scripts/construir.ts); nunca la aporta el integrador.
declare const URL_API: string;
export const urlApi = (): string => URL_API;

export type TipoWidget = 'hora' | 'divisas' | 'efemerides';
export type Tema = 'claro' | 'oscuro' | 'automatico';
export type Distribucion = 'tarjeta' | 'compacto' | 'cintillo';

interface DefinicionTipo {
  ruta: string;
  titulo: string;
  /** Filtros permitidos como atributos, con su validación. */
  filtros: Record<string, RegExp>;
  /** Intervalo por defecto y mínimo entre consultas (segundos). */
  intervaloPorDefecto: number;
  intervaloMinimo: number;
}

export const tipos: Record<TipoWidget, DefinicionTipo> = {
  // La hora se calcula en local tras una consulta; solo se resincroniza por cambios de horario.
  hora: { ruta: '/v1/hora', titulo: 'Hora mundial', filtros: { zonas: /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}(,[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}){0,49}$/, ciudad: /^[\p{L}\p{M}0-9 .'-]{2,60}$/u, pais: /^[A-Za-z]{2}$/ }, intervaloPorDefecto: 3600, intervaloMinimo: 3600 },
  divisas: { ruta: '/v1/divisas', titulo: 'Tipos de cambio', filtros: { base: /^[A-Za-z]{3}$/, mercado: /^(oficial-cuba|informal-cuba)$/ }, intervaloPorDefecto: 3600, intervaloMinimo: 3600 },
  efemerides: { ruta: '/v1/efemerides', titulo: 'Efemérides', filtros: { dia: /^([1-9]|[12]\d|3[01])$/, mes: /^([1-9]|1[0-2])$/, categoria: /^(historia|ciencia|cultura|deporte)$/, 'tipo-efemeride': /^(destacadas|acontecimientos|nacimientos|fallecimientos|cuba)$/, cantidad: /^([1-9]|10)$/ }, intervaloPorDefecto: 86_400, intervaloMinimo: 86_400 },
};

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

  let filtros: Record<string, string> = {};
  for (const [nombre, patron] of Object.entries(definicion.filtros)) {
    const valor = atributo(nombre);
    if (valor !== null && patron.test(valor)) filtros[nombre] = valor;
  }
  // Las efemérides necesitan día y mes: sin ellos se muestran las de hoy (fecha del navegador).
  if (tipo === 'efemerides' && (!filtros['dia'] || !filtros['mes'])) {
    const hoy = new Date();
    filtros['dia'] = String(hoy.getDate());
    filtros['mes'] = String(hoy.getMonth() + 1);
  }
  if (tipo === 'efemerides') {
    // En HTML «tipo» ya elige el widget: la lista va en «tipo-efemeride» y viaja como «tipo» a la API.
    const { 'tipo-efemeride': lista, ...resto } = filtros;
    filtros = { ...resto, ...(lista && { tipo: lista }), cantidad: resto['cantidad'] ?? (distribucion === 'cintillo' ? '3' : '5') };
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
