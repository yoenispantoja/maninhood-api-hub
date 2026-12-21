import { esquemaInstantaneaDivisasInformal, monedasInformales, type InstantaneaDivisasInformal } from '@maninhood/contratos';
import { cubaAUtc, numeroDeMes } from './cuba.js';
import { ErrorDatos, type ContextoColector, type FuenteColector, type SalidaInstantanea } from './tipos.js';

/**
 * Mercado informal-cuba de /v1/divisas: la página de CiberCuba sobre el cambio de moneda
 * (https://www.cibercuba.com/tags/cambio-moneda), como hace Chismecitos. Es una referencia
 * informal que publica un medio; no es una tasa oficial y así se dice en cada respuesta.
 *
 * La página pesa ~190 KB, casi toda marcación ajena: en lugar de analizarla entera se recorta
 * con `indexOf` el bloque `div.tasa` (el encabezado con fecha y hora de Cuba y tres filas
 * USD/EUR/MLC) y solo ese fragmento se lee (CPU acotada en el plan Free). Solo se extraen
 * tres cifras y la fecha; nunca texto editorial.
 *
 * Aprobada por Yoenis el 21/12/2026 mientras CiberCuba responde a la solicitud de permiso;
 * su aviso legal prohíbe reutilizar sin autorización (ver documentacion/fuentes/divisas.md).
 * Retirable al instante y sin afectar al mercado oficial.
 */

export const ID_FUENTE_INFORMAL = 'cibercuba-cambio-informal';
export const SEGMENTO_INFORMAL = 'informal-cuba';
/** De 2 a 4 lecturas al día: cada 6 h como máximo. */
export const MINUTOS_ENTRE_LECTURAS_INFORMAL = 360;
const MAX_BYTES = 400_000;
const TOLERANCIA_FUTURO_MS = 30 * 60_000;
const MARCA = 'class="text-center tasa"';

type Tasas = InstantaneaDivisasInformal['datos']['tasas'];

/** «968», «1.011», «1011,5» o «1,011.5» → número, o null. */
function numero(texto: string): number | null {
  const t = texto.trim();
  if (!/^\d[\d.,]*$/.test(t)) return null;
  const decimal = Math.max(t.lastIndexOf('.'), t.lastIndexOf(','));
  const separador = decimal >= 0 ? (t[decimal] as string) : null;
  const cola = decimal >= 0 ? t.slice(decimal + 1) : '';
  // Un único separador seguido de 3 cifras es de miles («1.011»); en otro caso es decimal.
  const esMiles = separador !== null && cola.length === 3 && t.split(separador).length === 2 && !t.includes(separador === '.' ? ',' : '.');
  const limpio = separador !== null && !esMiles ? `${t.slice(0, decimal).replace(/[.,]/g, '')}.${cola}` : t.replace(/[.,]/g, '');
  const n = Number(limpio);
  return Number.isFinite(n) ? n : null;
}

const sinEtiquetas = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

/** Comprobaciones de sentido, como en Chismecitos: si fallan se conserva el último valor bueno. */
export function comprobarCoherencia(tasas: Tasas): void {
  const { USD, EUR, MLC } = tasas;
  if (USD === undefined || EUR === undefined || MLC === undefined) throw new ErrorDatos('Faltan tasas (USD, EUR y MLC) en la página de CiberCuba.');
  for (const [moneda, valor] of Object.entries(tasas)) {
    if (!(valor > 0 && valor <= 1e6)) throw new ErrorDatos(`La tasa de ${moneda} está fuera de rango.`);
  }
  if (EUR / USD < 0.7 || EUR / USD > 1.6) throw new ErrorDatos('La relación EUR/USD no es coherente.');
  if (MLC / USD < 0.25 || MLC / USD > 1.5) throw new ErrorDatos('La relación MLC/USD no es coherente.');
}

/** Función pura: HTML de la página (no confiable) → tasas, fecha de la fuente e instante de su publicación. */
export function convertirCiberCuba(html: string, ahora: Date): { datos: InstantaneaDivisasInformal['datos']; actualizadoEn: Date } {
  const i = html.indexOf(MARCA);
  const fin = i < 0 ? -1 : html.indexOf('</ul>', i);
  if (i < 0 || fin < 0 || fin - i > 3000) throw new ErrorDatos('La página de CiberCuba no trae el bloque de tasas (cambió su estructura).');
  const bloque = html.slice(i, fin);

  const cabecera = /<h2>([^<]{5,80})<\/h2>/.exec(bloque)?.[1] ?? '';
  const f = /(\d{1,2})\s+([A-Za-zÁÉÍÓÚáéíóúñÑ]+),?\s+(\d{4})\s*-\s*(\d{1,2}):(\d{2})/.exec(cabecera);
  const mes = f ? numeroDeMes(f[2] as string) : 0;
  const publicada = f && mes ? cubaAUtc(Number(f[3]), mes, Number(f[1]), Number(f[4]), Number(f[5])) : null;
  if (!f || !publicada) throw new ErrorDatos('No se pudo leer la fecha de la página de CiberCuba.');
  if (publicada.getTime() > ahora.getTime() + TOLERANCIA_FUTURO_MS) throw new ErrorDatos('La fecha de la página de CiberCuba está en el futuro.');

  const tasas: Tasas = {};
  for (const fila of bloque.slice(bloque.indexOf('<ul')).split('<li>').slice(1)) {
    const texto = sinEtiquetas(fila);
    const moneda = monedasInformales.find((m) => texto.includes(`( ${m} )`));
    if (!moneda) continue;
    const valor = /:\s*([\d.,]+)\s*CUP\s*$/.exec(texto)?.[1];
    const n = valor === undefined ? null : numero(valor);
    if (n === null || tasas[moneda] !== undefined) throw new ErrorDatos(`Tasa de ${moneda} ilegible o repetida en la página de CiberCuba.`);
    tasas[moneda] = n;
  }
  comprobarCoherencia(tasas);

  const fecha = `${f[3]}-${String(mes).padStart(2, '0')}-${(f[1] as string).padStart(2, '0')}`;
  return { datos: { fecha, tasas }, actualizadoEn: publicada };
}

/** Una lectura condicional de la página; `null` si no hay nada nuevo que publicar. */
export async function recopilarInformal(contexto: ContextoColector, fuente: FuenteColector): Promise<SalidaInstantanea | null> {
  const lectura = await contexto.leer(fuente, new URL(fuente.url), {
    clave: 'pagina',
    tipos: ['text/html'],
    maximoBytes: MAX_BYTES,
    minimoMinutos: MINUTOS_ENTRE_LECTURAS_INFORMAL,
  });
  if (lectura.estado === 'sin_cambios') return null;
  try {
    const { datos, actualizadoEn } = convertirCiberCuba(lectura.texto, contexto.ahora);
    esquemaInstantaneaDivisasInformal.shape.datos.parse(datos);
    return { segmento: SEGMENTO_INFORMAL, datos, fechaActualizacion: actualizadoEn.toISOString(), fuentesUsadas: [fuente.id] };
  } catch (error) {
    // Contenido rechazado: la siguiente lectura debe ser completa y el último valor bueno se conserva.
    contexto.descartarLectura(fuente, 'pagina');
    throw error;
  }
}
