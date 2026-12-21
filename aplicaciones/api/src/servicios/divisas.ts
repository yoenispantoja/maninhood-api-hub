import { esquemaConsultaDivisas, esquemaInstantaneaDivisas, esquemaInstantaneaDivisasCuba, esquemaInstantaneaDivisasInformal, monedasBcc, monedasInformales, monedasInternacionales, tiposTasaCuba } from '@maninhood/contratos';
import type { z } from 'zod';
import { evaluarFrescura } from '../almacenamiento/frescura.js';
import { claveInstantanea } from '../almacenamiento/instantaneas-kv.js';
import { esError, type DefinicionServicio, type ErrorServicio, type ResultadoDatos } from './tipos.js';

type ConsultaDivisas = z.output<typeof esquemaConsultaDivisas>;
const ADMITIDAS = new Set<string>(monedasInternacionales);
const ADMITIDAS_BCC = new Set<string>(monedasBcc);
const ADMITIDAS_INFORMAL = new Set<string>(monedasInformales);
const SIN_DATOS: ErrorServicio = { estado: 503, codigo: 'DATOS_NO_DISPONIBLES', mensaje: 'No hay tipos de cambio disponibles.' };

const SIN_FUENTE_INFORMAL: ErrorServicio = {
  estado: 503,
  codigo: 'DATOS_NO_DISPONIBLES',
  mensaje: 'El mercado informal-cuba no está disponible ahora (su fuente no está activa o aún no hay una lectura válida). Usa mercado=oficial-cuba.',
};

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
  const tipoOficial = consulta.tipo === 'informal' ? undefined : consulta.tipo;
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
  const tipos = tipoOficial ? [tipoOficial] : tiposTasaCuba;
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

const AVISO_INFORMAL = 'Referencia informal publicada por CiberCuba, un medio de comunicación; no es una tasa oficial ni una cotización operativa.';

/** Tasas informales: una fila por moneda con la fecha de la fuente; sin cálculo cruzado y siempre con su aviso. */
async function resolverInformal(consulta: ConsultaDivisas, { instantaneas, reloj }: Contexto, servicio: string) {
  const bruta = await instantaneas.leer(claveInstantanea(servicio, 'informal-cuba'));
  if (bruta === null) return SIN_FUENTE_INFORMAL;
  const analizada = esquemaInstantaneaDivisasInformal.safeParse(bruta);
  if (!analizada.success) {
    console.error('Instantánea de divisas informal-cuba no válida');
    return SIN_FUENTE_INFORMAL;
  }
  const { datos: publicacion, ...instantanea } = analizada.data;
  const frescura = evaluarFrescura(instantanea, reloj.ahora());
  if (!frescura.servible) return SIN_FUENTE_INFORMAL;
  const advertencias = [AVISO_INFORMAL, ...frescura.advertencias];
  const datos = (consulta.base ? [consulta.base] : monedasInformales).flatMap((base) => {
    const tasa = publicacion.tasas[base as keyof typeof publicacion.tasas];
    if (tasa === undefined) {
      advertencias.push(`Sin tasa publicada para ${base}.`);
      return [];
    }
    return [{ base, moneda: 'CUP', tasa, fecha: publicacion.fecha, mercado: 'informal-cuba', tipo: 'informal' }];
  });
  return {
    datos,
    metadatos: {
      fuentes: instantanea.fuentes,
      fechaActualizacion: instantanea.fechaActualizacion,
      fechaCaducidad: instantanea.fechaCaducidad,
      desactualizado: frescura.desactualizado,
      versionDatos: instantanea.versionDatos,
      advertencias,
    },
  };
}

type MercadoCuba = 'oficial-cuba' | 'informal-cuba';
type Parcial = { mercado: MercadoCuba; resultado: ResultadoDatos };

/** Qué mercados de Cuba entran en una consulta: el filtro de mercado, base y tipo se aplican a todos por igual. */
function mercadosQueParticipan(consulta: ConsultaDivisas): MercadoCuba[] {
  const candidatos: MercadoCuba[] = consulta.mercado === 'oficial-cuba' || consulta.mercado === 'informal-cuba' ? [consulta.mercado] : ['oficial-cuba', 'informal-cuba'];
  return candidatos.filter((m) => {
    if (m === 'oficial-cuba') return consulta.tipo !== 'informal' && (!consulta.base || ADMITIDAS_BCC.has(consulta.base));
    return (!consulta.tipo || consulta.tipo === 'informal') && (!consulta.base || ADMITIDAS_INFORMAL.has(consulta.base));
  });
}

/**
 * Sin `mercado`: todas las tasas del día de los mercados de Cuba con datos, en una sola respuesta. Una lectura de KV
 * por mercado. Si un mercado no tiene instantánea (fuente pausada, sin lectura válida o vencida) se devuelven los
 * demás con un aviso, no un error; la frescura es de cada mercado y cada aviso lo nombra.
 */
async function resolverJuntos(consulta: ConsultaDivisas, deps: Contexto, servicio: string): Promise<ResultadoDatos | ErrorServicio> {
  const participantes = mercadosQueParticipan(consulta);
  const resultados: { mercado: MercadoCuba; resultado: ResultadoDatos | ErrorServicio }[] = await Promise.all(participantes.map(async (mercado) => ({ mercado, resultado: mercado === 'oficial-cuba' ? await resolverCuba(consulta, deps, servicio) : await resolverInformal(consulta, deps, servicio) })));
  const buenos = resultados.filter((r): r is Parcial => !esError(r.resultado));
  if (buenos.length === 0) return SIN_DATOS;
  const advertencias = [
    ...resultados.filter((r) => esError(r.resultado)).map((r) => `El mercado ${r.mercado} no está disponible ahora (su fuente no está activa o no hay una lectura válida); se muestran los demás.`),
    ...buenos.filter((r) => r.resultado.metadatos.desactualizado).map((r) => `${r.mercado}: datos desactualizados; última actualización de la fuente ${r.resultado.metadatos.fechaActualizacion}.`),
    ...buenos.flatMap((r) => (r.resultado.metadatos.advertencias ?? []).map((a) => `${r.mercado}: ${a}`)),
  ];
  const fuentes = new Map(buenos.flatMap((r) => r.resultado.metadatos.fuentes).map((f) => [f.nombre, f]));
  const metadatos = buenos.map((r) => r.resultado.metadatos);
  return {
    datos: buenos.flatMap((r) => r.resultado.datos),
    metadatos: {
      fuentes: [...fuentes.values()],
      fechaActualizacion: metadatos.map((m) => m.fechaActualizacion).sort().at(-1) as string,
      fechaCaducidad: metadatos.map((m) => m.fechaCaducidad).sort()[0] as string,
      // «Desactualizado» solo si lo están todos los mercados servidos; los avisos dicen cuál y desde cuándo.
      desactualizado: metadatos.every((m) => m.desactualizado),
      versionDatos: buenos.map((r) => `${r.mercado}:${r.resultado.metadatos.versionDatos}`).join('+'),
      advertencias,
    },
  };
}

export const servicioDivisas: DefinicionServicio<ConsultaDivisas> = {
  contrato: 'divisas',
  camposMinimos: ['moneda'],
  esquemaConsulta: esquemaConsultaDivisas,
  validar({ base, monedas, mercado, tipo }) {
    if (mercado === undefined) {
      // Sin mercado: se consultan a la vez oficial-cuba e informal-cuba.
      const admitidas = tipo === 'informal' ? ADMITIDAS_INFORMAL : tipo ? ADMITIDAS_BCC : new Set([...ADMITIDAS_BCC, ...ADMITIDAS_INFORMAL]);
      if (base && !admitidas.has(base)) return { estado: 422, codigo: 'MONEDA_NO_ADMITIDA', mensaje: `Ningún mercado de Cuba publica la moneda ${base}${tipo ? ` con tipo ${tipo}` : ''}.` };
      if (monedas && (monedas.length !== 1 || monedas[0] !== 'CUP')) return { estado: 422, codigo: 'MONEDA_NO_ADMITIDA', mensaje: 'En los mercados de Cuba la moneda destino es solo CUP.' };
      return null;
    }
    if (mercado === 'informal-cuba') {
      if (base && !ADMITIDAS_INFORMAL.has(base)) return { estado: 422, codigo: 'MONEDA_NO_ADMITIDA', mensaje: `El mercado informal-cuba solo publica ${monedasInformales.join(', ')}.` };
      if (monedas && (monedas.length !== 1 || monedas[0] !== 'CUP')) return { estado: 422, codigo: 'MONEDA_NO_ADMITIDA', mensaje: 'En informal-cuba la moneda destino es solo CUP.' };
      if (tipo && tipo !== 'informal') return { estado: 400, codigo: 'PARAMETRO_NO_VALIDO', mensaje: 'En informal-cuba el único tipo es informal.' };
      return null;
    }
    if (mercado === 'oficial-cuba') {
      if (tipo === 'informal') return { estado: 400, codigo: 'PARAMETRO_NO_VALIDO', mensaje: 'El tipo informal solo existe en mercado=informal-cuba.' };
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
    if (consulta.mercado === undefined) return resolverJuntos(consulta, dependencias, servicio);
    if (consulta.mercado === 'oficial-cuba') return resolverCuba(consulta, dependencias, servicio);
    if (consulta.mercado === 'informal-cuba') return resolverInformal(consulta, dependencias, servicio);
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
