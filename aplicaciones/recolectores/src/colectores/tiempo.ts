import {
  ANTIGUEDAD_MAXIMA_TIEMPO_HORAS,
  HORAS_POR_DIA_TIEMPO,
  VIGENCIA_TIEMPO_HORAS,
  ciudadesTiempo,
  esquemaInstantaneaTiempo,
  type CiudadTiempo,
  type DiaTiempo,
} from '@maninhood/contratos';
import { z } from 'zod';
import { ErrorRed } from '../red.js';
import { ErrorDatos, type Colector, type ContextoColector, type SalidaInstantanea } from './tipos.js';

/**
 * Colector de /v1/tiempo: MET Norway Locationforecast 2.0 (compact). Una lectura
 * por ciudad con If-Modified-Since y respeto de Expires, y como mucho una cada 12 h por ciudad
 * (22 ciudades ≈ 44 llamadas al día). Cada ejecución lee como mucho 8 ciudades —las más atrasadas—
 * para no pasar de los 50 subrequests ni de los 10 ms de CPU del plan Free; el resto sigue pendiente
 * y se lee en las ejecuciones siguientes. Valida unidades,
 * actualización del modelo (≤ 24 h), coordenadas (±0,02°), 24 puntos horarios
 * completos y rangos físicos; una ciudad inválida no tumba a las demás: se
 * conserva su último pronóstico (que la API marcará desactualizado o no disponible).
 */

const HORA_MS = 3_600_000;
const MAX_BYTES = 131_072;
/** Solo se examinan las primeras entradas: 48 h horarias caben de sobra (el resto es CPU perdida). */
const MAX_ENTRADAS = 72;
/** Lecturas de red por ejecución (límite de 50 subrequests y 10 ms de CPU en Workers Free). */
const CIUDADES_POR_EJECUCION = 8;
/** Cada ciudad se vuelve a leer como mucho cada 12 h, aunque MET diga que ya hay modelo nuevo. */
const MINUTOS_ENTRE_LECTURAS = 720;
/** Tras un fallo no se reintenta esa ciudad hasta pasadas 3 h: un proveedor caído no gasta el presupuesto. */
const MINUTOS_TRAS_FALLO = 180;

const numero = z.number().finite();
const esquemaMet = z.object({
  geometry: z.object({ coordinates: z.array(numero).min(2).max(3) }),
  properties: z.object({
    meta: z.object({
      updated_at: z.iso.datetime({ offset: true }),
      units: z.object({ air_temperature: z.string(), precipitation_amount: z.string() }),
    }),
    timeseries: z.array(z.unknown()).min(1).max(500),
  }),
});
const esquemaEntrada = z.object({
  time: z.iso.datetime({ offset: true }),
  data: z.object({
    instant: z.object({ details: z.object({ air_temperature: numero.optional() }) }),
    next_1_hours: z
      .object({ summary: z.object({ symbol_code: z.string().max(60) }), details: z.object({ precipitation_amount: numero.optional() }) })
      .optional(),
  }),
});

const SIMBOLO = /^[a-z_]+$/;
const SUFIJO = /_(day|night|polartwilight)$/;

/** Descripción en español por precedencia de símbolos: tormenta > aguanieve > nieve > lluvia > el más frecuente. */
export function describirSimbolos(simbolos: readonly string[]): { descripcion: string; simbolo: string } {
  const frecuente = (lista: readonly string[]) => {
    const cuenta = new Map<string, number>();
    for (const s of lista) cuenta.set(s, (cuenta.get(s) ?? 0) + 1);
    return [...cuenta].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? lista[0] ?? 'cloudy';
  };
  const conPalabra = (palabra: string) => simbolos.filter((s) => s.includes(palabra));
  for (const [palabra, descripcion] of [
    ['thunder', 'Posibles tormentas'],
    ['sleet', 'Aguanieve'],
    ['snow', 'Nieve'],
    ['rain', 'Lluvia por momentos'],
  ] as const) {
    const coincidencias = conPalabra(palabra);
    if (coincidencias.length > 0) return { descripcion, simbolo: frecuente(coincidencias) };
  }
  const principal = frecuente(simbolos);
  const descripciones: Record<string, string> = { clearsky: 'Despejado', fair: 'Poco nuboso', partlycloudy: 'Parcialmente nuboso', cloudy: 'Nuboso', fog: 'Niebla' };
  const descripcion = descripciones[principal];
  if (!descripcion) throw new ErrorDatos('Símbolo meteorológico desconocido.');
  return { descripcion, simbolo: principal };
}

const redondear1 = (n: number) => Math.round(n * 10) / 10;

/** Agrega 24 horas consecutivas desde `inicio`; null si falta o es inválido algún punto. */
function ventana(horas: Map<number, { temp: number; mm: number; simbolo: string }>, inicio: number): DiaTiempo | null {
  const puntos = [];
  for (let h = 0; h < HORAS_POR_DIA_TIEMPO; h++) {
    const p = horas.get(inicio + h * HORA_MS);
    if (!p) return null;
    puntos.push(p);
  }
  const temperaturas = puntos.map((p) => p.temp);
  const { descripcion, simbolo } = describirSimbolos(puntos.map((p) => p.simbolo));
  return {
    desde: new Date(inicio).toISOString(),
    hasta: new Date(inicio + HORAS_POR_DIA_TIEMPO * HORA_MS).toISOString(),
    minima: Math.floor(Math.min(...temperaturas)),
    maxima: Math.ceil(Math.max(...temperaturas)),
    lluviaMm: redondear1(puntos.reduce((suma, p) => suma + p.mm, 0)),
    simbolo,
    descripcion,
    horas: puntos.map((p) => ({ temperatura: redondear1(p.temp), lluviaMm: redondear1(p.mm), simbolo: p.simbolo })),
  };
}

/**
 * Función pura: respuesta de MET (no confiable) → pronóstico validado de una
 * ciudad. Lanza ErrorDatos con el motivo; el llamante decide si conserva el anterior.
 */
export function convertirMet(bruto: unknown, ciudad: (typeof ciudadesTiempo)[number], ahora: Date): CiudadTiempo {
  const analizada = esquemaMet.safeParse(bruto);
  if (!analizada.success) throw new ErrorDatos('Respuesta meteorológica con formato inesperado.');
  const { geometry, properties } = analizada.data;
  if (properties.meta.units.air_temperature !== 'celsius' || properties.meta.units.precipitation_amount !== 'mm') throw new ErrorDatos('Unidades meteorológicas inesperadas.');
  const actualizado = Date.parse(properties.meta.updated_at);
  if (actualizado < ahora.getTime() - ANTIGUEDAD_MAXIMA_TIEMPO_HORAS * HORA_MS || actualizado > ahora.getTime() + 5 * 60_000) throw new ErrorDatos('El modelo meteorológico no está actualizado.');
  const [lon, lat] = geometry.coordinates as [number, number];
  if (Math.abs(lon - ciudad.longitud) > 0.02 || Math.abs(lat - ciudad.latitud) > 0.02) throw new ErrorDatos('La previsión no corresponde a la ciudad.');

  const inicio = Math.floor(ahora.getTime() / HORA_MS) * HORA_MS;
  const horas = new Map<number, { temp: number; mm: number; simbolo: string }>();
  for (const crudo of properties.timeseries.slice(0, MAX_ENTRADAS)) {
    const entrada = esquemaEntrada.safeParse(crudo);
    if (!entrada.success) continue;
    const t = Date.parse(entrada.data.time);
    const { instant, next_1_hours: siguiente } = entrada.data.data;
    const temp = instant.details.air_temperature;
    const mm = siguiente?.details.precipitation_amount;
    const codigo = siguiente?.summary.symbol_code;
    if (t < inicio || t >= inicio + 2 * HORAS_POR_DIA_TIEMPO * HORA_MS || temp === undefined || mm === undefined || codigo === undefined) continue;
    if (temp < -80 || temp > 65 || mm < 0 || mm > 1000 || !SIMBOLO.test(codigo)) continue;
    horas.set(t, { temp, mm, simbolo: codigo.replace(SUFIJO, '') });
  }
  const primera = ventana(horas, inicio);
  if (!primera) throw new ErrorDatos('Previsión horaria incompleta o inválida.');
  const segunda = ventana(horas, inicio + HORAS_POR_DIA_TIEMPO * HORA_MS);
  return { ciudadId: ciudad.id, actualizadoEn: new Date(actualizado).toISOString(), dias: segunda ? [primera, segunda] : [primera] };
}

async function recopilar(contexto: ContextoColector): Promise<SalidaInstantanea[]> {
  const fuente = contexto.fuentes.find((f) => f.rol === 'principal');
  if (!fuente) throw new ErrorDatos('La fuente de tiempo no está disponible.');
  // Primero se decide qué ciudades tocan (sin red ni KV): lo más atrasado primero, con tope por ejecución.
  const ahoraMs = contexto.ahora.getTime();
  const expira = (id: string) => Date.parse(fuente.lecturas[id]?.expira ?? '') || 0;
  const pendientes = ciudadesTiempo
    .filter((c) => expira(c.id) <= ahoraMs)
    .sort((a, b) => expira(a.id) - expira(b.id))
    .slice(0, CIUDADES_POR_EJECUCION);
  if (pendientes.length === 0) return [];
  const previo = esquemaInstantaneaTiempo.safeParse(await contexto.anterior('ciudades'));
  const anteriores = new Map((previo.success ? previo.data.datos.ciudades : []).map((c) => [c.ciudadId, c]));

  const nuevas = new Map<string, CiudadTiempo>();
  let errores = 0;
  let ultimoError: unknown;
  for (const ciudad of pendientes) {
    const destino = new URL(fuente.url);
    // MET pide como mucho 4 decimales en las coordenadas.
    destino.searchParams.set('lat', ciudad.latitud.toFixed(4));
    destino.searchParams.set('lon', ciudad.longitud.toFixed(4));
    try {
      const lectura = await contexto.leer(fuente, destino, {
        clave: ciudad.id,
        tipos: ['application/json'],
        maximoBytes: MAX_BYTES,
        cabeceras: { Accept: 'application/json' },
        // Sin pronóstico previo no sirve un «304»: se pide completo.
        condicional: anteriores.has(ciudad.id),
        minimoMinutos: MINUTOS_ENTRE_LECTURAS,
      });
      if (lectura.estado === 'sin_cambios') continue;
      let bruto: unknown;
      try {
        bruto = JSON.parse(lectura.texto);
      } catch {
        throw new ErrorDatos('JSON meteorológico no válido.');
      }
      try {
        nuevas.set(ciudad.id, convertirMet(bruto, ciudad, contexto.ahora));
      } catch (error) {
        contexto.descartarLectura(fuente, ciudad.id);
        throw error;
      }
    } catch (error) {
      if (!(error instanceof ErrorDatos || error instanceof ErrorRed || (error instanceof Error && error.name === 'ErrorRobots'))) throw error;
      errores++;
      ultimoError = error;
      const previa = fuente.lecturas[ciudad.id];
      fuente.lecturas[ciudad.id] = { ...previa, expira: new Date(ahoraMs + MINUTOS_TRAS_FALLO * 60_000).toISOString() };
      contexto.avisar(`${ciudad.nombre}: ${error.message}. Se conserva el pronóstico anterior.`);
    }
  }
  if (nuevas.size === 0) {
    // Todo «sin cambios» (o vigente) → nada que publicar; si todo falló, es un error de la ejecución.
    if (errores === pendientes.length) throw ultimoError;
    return [];
  }
  const ciudades = ciudadesTiempo.flatMap((c) => {
    const ciudad = nuevas.get(c.id) ?? anteriores.get(c.id);
    return ciudad ? [ciudad] : [];
  });
  const fechaActualizacion = new Date(Math.max(...ciudades.map((c) => Date.parse(c.actualizadoEn)))).toISOString();
  return [{ segmento: 'ciudades', datos: { ciudades }, fechaActualizacion, fuentesUsadas: [fuente.id] }];
}

export const colectorTiempo: Colector = {
  servicio: 'tiempo',
  // Se despierta cada hora para repartir las lecturas en tandas de 8 ciudades; cada ciudad solo se lee cada 12 h.
  actualizacionMinutos: 60,
  vigenciaSegundos: VIGENCIA_TIEMPO_HORAS * 3600,
  antiguedadMaximaSegundos: ANTIGUEDAD_MAXIMA_TIEMPO_HORAS * 3600,
  respaldo: false,
  esquemaInstantanea: esquemaInstantaneaTiempo,
  recopilar,
};
