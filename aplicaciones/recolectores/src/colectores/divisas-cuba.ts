import { esquemaInstantaneaDivisasCuba, monedasBcc, type InstantaneaDivisasCuba } from '@maninhood/contratos';
import { z } from 'zod';
import { ErrorRed } from '../red.js';
import { cubaAUtc, fechaCuba } from './cuba.js';
import { ErrorDatos, type Colector, type ContextoColector, type SalidaInstantanea } from './tipos.js';

/**
 * Colector de /v1/divisas (mercado oficial-cuba): API pública del Banco Central de
 * Cuba, endpoint `historico` de un solo día y una moneda por petición (la forma que
 * ya usa el cliente PHP del propietario). Una lectura por moneda y día: 13 llamadas
 * en cuanto el BCC publica la tasa de hoy y ninguna más hasta el día siguiente.
 *
 * Aprobada por Yoenis bajo su responsabilidad: los términos del BCC piden
 * autorización para reproducir (ver documentacion/fuentes/divisas.md).
 */

type TasasCuba = InstantaneaDivisasCuba['datos']['tasas'];

const MAX_BYTES = 4096;
const tasa = z.number().positive().max(1_000_000);
/** El BCC devuelve un arreglo con las filas del rango; con un día solo hay una (o ninguna si aún no publicó). */
const esquemaRespuesta = z.array(z.object({ fecha: z.iso.date(), tasaOficial: tasa.nullish(), tasaPublica: tasa.nullish(), tasaEspecial: tasa.nullish() })).max(5);

/** Función pura: respuesta del BCC (no confiable) → tasas de una moneda para la fecha pedida. */
export function convertirBcc(bruto: unknown, fecha: string): NonNullable<TasasCuba[keyof TasasCuba]> {
  const analizada = esquemaRespuesta.safeParse(bruto);
  if (!analizada.success) throw new ErrorDatos('Respuesta del BCC con formato inesperado.');
  const fila = analizada.data.find((f) => f.fecha === fecha);
  if (!fila) throw new ErrorDatos('El BCC aún no publica la tasa de hoy.');
  const { tasaOficial, tasaPublica, tasaEspecial } = fila;
  if (tasaOficial == null && tasaPublica == null && tasaEspecial == null) throw new ErrorDatos('El BCC no trae ninguna tasa para hoy.');
  return { ...(tasaOficial != null && { oficial: tasaOficial }), ...(tasaPublica != null && { publica: tasaPublica }), ...(tasaEspecial != null && { especial: tasaEspecial }) };
}

async function recopilar(contexto: ContextoColector): Promise<SalidaInstantanea[]> {
  const fuente = contexto.fuentes.find((f) => f.rol === 'principal');
  if (!fuente) throw new ErrorDatos('La fuente del BCC no está disponible.');
  const fecha = fechaCuba(contexto.ahora);
  const previo = esquemaInstantaneaDivisasCuba.safeParse(await contexto.anterior('oficial-cuba'));
  // Solo se reutiliza lo ya leído HOY (pasadas parciales); una tasa de otro día nunca se presenta con la fecha de hoy.
  const anteriores: TasasCuba = previo.success && previo.data.datos.fecha === fecha ? previo.data.datos.tasas : {};

  const nuevas: TasasCuba = {};
  let errores = 0;
  let ultimoError: unknown;
  for (const moneda of monedasBcc) {
    const destino = new URL(fuente.url);
    destino.searchParams.set('fechaInicio', fecha);
    destino.searchParams.set('fechaFin', fecha);
    destino.searchParams.set('codigoMoneda', moneda);
    try {
      const lectura = await contexto.leer(fuente, destino, {
        clave: moneda,
        tipos: ['application/json'],
        maximoBytes: MAX_BYTES,
        cabeceras: { Accept: 'application/json' },
        // Una vez al día: nada de «304» (sin copia previa no serviría) y se pide el cuerpo completo.
        sinValidadores: true,
        minimoMinutos: 1380,
      });
      if (lectura.estado === 'sin_cambios') continue;
      let bruto: unknown;
      try {
        bruto = JSON.parse(lectura.texto);
      } catch {
        throw new ErrorDatos('JSON del BCC no válido.');
      }
      try {
        nuevas[moneda] = convertirBcc(bruto, fecha);
      } catch (error) {
        contexto.descartarLectura(fuente, moneda);
        throw error;
      }
    } catch (error) {
      if (!(error instanceof ErrorDatos || error instanceof ErrorRed || (error instanceof Error && error.name === 'ErrorRobots'))) throw error;
      errores++;
      ultimoError = error;
      contexto.avisar(`${moneda}: ${error.message}. Queda sin tasa hasta la próxima pasada.`);
      // Si la primera moneda aún no está publicada, el resto tampoco: se reintenta en la próxima pasada con 1 sola llamada.
      if (moneda === monedasBcc[0]) throw error;
    }
  }
  if (Object.keys(nuevas).length === 0) {
    if (errores > 0) throw ultimoError;
    return [];
  }
  // Las monedas que fallaron quedan fuera (la API avisa «sin tasa publicada»); no se rellenan con días anteriores.
  const tasas: TasasCuba = { ...anteriores, ...nuevas };
  const inicioDia = cubaAUtc(Number(fecha.slice(0, 4)), Number(fecha.slice(5, 7)), Number(fecha.slice(8, 10)), 0, 0) ?? contexto.ahora;
  return [{ segmento: 'oficial-cuba', datos: { fecha, tasas }, fechaActualizacion: inicioDia.toISOString(), fuentesUsadas: [fuente.id] }];
}

export const colectorDivisasCuba: Colector = {
  servicio: 'divisas',
  // Una tasa nueva al día: se intenta cada 6 h hasta que el BCC publique la de hoy.
  actualizacionMinutos: 360,
  vigenciaSegundos: 36 * 3600,
  antiguedadMaximaSegundos: 5 * 86_400,
  respaldo: false,
  esquemaInstantanea: esquemaInstantaneaDivisasCuba,
  recopilar,
};
