import { esquemaInstantaneaDivisasCuba, esquemaInstantaneaDivisasInformal, monedasBcc, type InstantaneaDivisasCuba } from '@maninhood/contratos';
import { z } from 'zod';
import { ErrorRed } from '../red.js';
import { ID_FUENTE_INFORMAL, recopilarInformal } from './divisas-informal.js';
import { cubaAUtc, fechaCuba } from './cuba.js';
import { ErrorDatos, type Colector, type ContextoColector, type FuenteColector, type SalidaInstantanea } from './tipos.js';

/**
 * Colector de /v1/divisas (mercado oficial-cuba): API pública del Banco Central de
 * Cuba, endpoint `historico` de un solo día y una moneda por petición (la forma que
 * ya usa el cliente PHP del propietario). Una lectura por moneda y día: 13 llamadas
 * en cuanto el BCC publica la tasa de hoy y ninguna más hasta el día siguiente.
 *
 * El mismo colector atiende el mercado informal-cuba (CiberCuba, ver divisas-informal.ts): cada
 * mercado se lee solo si su fuente está aprobada y el fallo de uno no impide publicar el otro.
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

async function recopilarOficial(contexto: ContextoColector, fuente: FuenteColector): Promise<SalidaInstantanea[]> {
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

const esFalloDeFuente = (e: unknown): e is Error => e instanceof ErrorDatos || e instanceof ErrorRed || (e instanceof Error && e.name === 'ErrorRobots');

/** Cada mercado con fuente aprobada se lee por separado: si uno falla, el otro se publica y la incidencia queda registrada. */
async function recopilar(contexto: ContextoColector): Promise<SalidaInstantanea[]> {
  const oficial = contexto.fuentes.find((f) => f.id === 'bcc-api-tasas');
  const informal = contexto.fuentes.find((f) => f.id === ID_FUENTE_INFORMAL);
  if (!oficial && !informal) throw new ErrorDatos('Ninguna fuente de divisas está disponible.');
  const salidas: SalidaInstantanea[] = [];
  const fallos: Error[] = [];
  const intentar = async (nombre: string, tarea: () => Promise<SalidaInstantanea[]>) => {
    try {
      salidas.push(...(await tarea()));
    } catch (error) {
      if (!esFalloDeFuente(error)) throw error;
      fallos.push(error);
      contexto.incidencia(`Divisas ${nombre}: ${error.message}`);
    }
  };
  if (oficial) await intentar('oficial-cuba', () => recopilarOficial(contexto, oficial));
  if (informal) await intentar('informal-cuba', async () => {
    const salida = await recopilarInformal(contexto, informal);
    return salida ? [salida] : [];
  });
  // Si nada se pudo publicar y hubo un fallo, la ejecución falla (y registra su incidencia); si algo se publicó, el fallo queda como aviso.
  if (salidas.length === 0 && fallos.length > 0) throw fallos[0];
  for (const fallo of fallos) contexto.avisar(fallo.message);
  return salidas;
}

export const colectorDivisasCuba: Colector = {
  servicio: 'divisas',
  // El BCC publica una tasa al día y CiberCuba se lee de 2 a 4 veces (mínimo 6 h entre lecturas): se intenta cada 6 h.
  actualizacionMinutos: 360,
  vigenciaSegundos: 36 * 3600,
  antiguedadMaximaSegundos: 5 * 86_400,
  respaldo: false,
  // Cada mercado publica su propio segmento: el ejecutor valida la salida con el esquema que le corresponde.
  esquemaInstantanea: z.union([esquemaInstantaneaDivisasCuba, esquemaInstantaneaDivisasInformal]),
  recopilar,
};
