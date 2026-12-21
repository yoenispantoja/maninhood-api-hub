import { esquemaConsultaDivisas, esquemaInstantaneaDivisas, esquemaInstantaneaDivisasCuba, monedasBcc, monedasInternacionales, tiposTasaCuba } from '@maninhood/contratos';
import type { z } from 'zod';
import { evaluarFrescura } from '../almacenamiento/frescura.js';
import { claveInstantanea } from '../almacenamiento/instantaneas-kv.js';
import type { DefinicionServicio, ErrorServicio } from './tipos.js';

type ConsultaDivisas = z.output<typeof esquemaConsultaDivisas>;
const ADMITIDAS = new Set<string>(monedasInternacionales);
const ADMITIDAS_BCC = new Set<string>(monedasBcc);
const SIN_DATOS: ErrorServicio = { estado: 503, codigo: 'DATOS_NO_DISPONIBLES', mensaje: 'No hay tipos de cambio disponibles.' };

const SIN_FUENTE_INTERNACIONAL: ErrorServicio = {
  estado: 503,
  codigo: 'DATOS_NO_DISPONIBLES',
  mensaje: 'El mercado internacional aún no tiene una fuente aprobada. Usa mercado=oficial-cuba.',
};

/** Redondeo a 6 cifras significativas: evita falsa precisión en tasas cruzadas. */
const redondear = (valor: number) => Number(valor.toPrecision(6));

type Contexto = Parameters<NonNullable<DefinicionServicio<ConsultaDivisas>['resolver']>>[1];

/** Tasas oficiales del BCC: una fila por moneda y tipo, en CUP por unidad. Sin cálculo cruzado. */
async function resolverCuba(consulta: ConsultaDivisas, { instantaneas, reloj }: Contexto, servicio: string) {
  const bruta = await instantaneas.leer(claveInstantanea(servicio, 'oficial-cuba'));
  if (bruta === null) return SIN_DATOS;
  const analizada = esquemaInstantaneaDivisasCuba.safeParse(bruta);
  if (!analizada.success) {
    console.error('Instantánea de divisas oficial-cuba no válida');
    return SIN_DATOS;
  }
  const { datos: publicacion, ...instantanea } = analizada.data;
  const frescura = evaluarFrescura(instantanea, reloj.ahora());
  if (!frescura.servible) return SIN_DATOS;
  const advertencias = [...frescura.advertencias];
  const tipos = consulta.tipo ? [consulta.tipo] : tiposTasaCuba;
  const datos = (consulta.base ? [consulta.base] : monedasBcc).flatMap((base) => {
    const tasas = publicacion.tasas[base as keyof typeof publicacion.tasas];
    if (!tasas) {
      advertencias.push(`Sin tasa publicada para ${base}.`);
      return [];
    }
    return tipos.flatMap((tipo) => (tasas[tipo] === undefined ? [] : [{ base, moneda: 'CUP', tasa: tasas[tipo], fecha: publicacion.fecha, mercado: 'oficial-cuba', tipo }]));
  });
  return {
    datos,
    metadatos: {
      fuentes: instantanea.fuentes,
      fechaActualizacion: instantanea.fechaActualizacion,
      fechaCaducidad: instantanea.fechaCaducidad,
      desactualizado: frescura.desactualizado,
      versionDatos: instantanea.versionDatos,
      ...(advertencias.length > 0 && { advertencias }),
    },
  };
}

export const servicioDivisas: DefinicionServicio<ConsultaDivisas> = {
  contrato: 'divisas',
  camposMinimos: ['moneda'],
  esquemaConsulta: esquemaConsultaDivisas,
  validar({ base, monedas, mercado }) {
    if (mercado === 'oficial-cuba') {
      if (base && !ADMITIDAS_BCC.has(base)) return { estado: 422, codigo: 'MONEDA_NO_ADMITIDA', mensaje: `El BCC no publica la moneda ${base}.` };
      // El resultado siempre está en CUP: cualquier otra moneda destino no existe en este mercado.
      if (monedas && (monedas.length !== 1 || monedas[0] !== 'CUP')) return { estado: 422, codigo: 'MONEDA_NO_ADMITIDA', mensaje: 'En oficial-cuba la moneda destino es solo CUP.' };
      return null;
    }
    const noAdmitida = [base ?? 'EUR', ...(monedas ?? [])].find((m) => !ADMITIDAS.has(m));
    return noAdmitida
      ? { estado: 422, codigo: 'MONEDA_NO_ADMITIDA', mensaje: `La moneda ${noAdmitida} no está disponible en el mercado internacional.` }
      : null;
  },
  async resolver(consulta, dependencias, servicio) {
    const { instantaneas, reloj } = dependencias;
    if (consulta.mercado === 'oficial-cuba') return resolverCuba(consulta, dependencias, servicio);
    const bruta = await instantaneas.leer(claveInstantanea(servicio, 'internacional'));
    if (bruta === null) return SIN_FUENTE_INTERNACIONAL;
    const analizada = esquemaInstantaneaDivisas.safeParse(bruta);
    if (!analizada.success) {
      console.error('Instantánea de divisas no válida');
      return SIN_DATOS;
    }
    const { datos: publicacion, ...instantanea } = analizada.data;
    const frescura = evaluarFrescura(instantanea, reloj.ahora());
    const base = consulta.base ?? 'EUR';
    const tasaBase = publicacion.tasasEur[base as keyof typeof publicacion.tasasEur];
    if (!frescura.servible || tasaBase === undefined) return SIN_DATOS;

    const destino = consulta.monedas ?? monedasInternacionales.filter((m) => m !== base);
    const advertencias = [...frescura.advertencias];
    const datos = destino.flatMap((moneda) => {
      const tasa = publicacion.tasasEur[moneda as keyof typeof publicacion.tasasEur];
      if (tasa === undefined) {
        advertencias.push(`Sin cotización publicada para ${moneda}.`);
        return [];
      }
      return [{ base, moneda, tasa: redondear(tasa / tasaBase), fecha: publicacion.fecha, mercado: 'internacional' }];
    });
    return {
      datos,
      metadatos: {
        fuentes: instantanea.fuentes,
        fechaActualizacion: instantanea.fechaActualizacion,
        fechaCaducidad: instantanea.fechaCaducidad,
        desactualizado: frescura.desactualizado,
        versionDatos: instantanea.versionDatos,
        ...(advertencias.length > 0 && { advertencias }),
      },
    };
  },
};
