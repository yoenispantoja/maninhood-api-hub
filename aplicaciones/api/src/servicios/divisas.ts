import { esquemaConsultaDivisas, esquemaInstantaneaDivisas, monedasInternacionales } from '@maninhood/contratos';
import type { z } from 'zod';
import { evaluarFrescura } from '../almacenamiento/frescura.js';
import { claveInstantanea } from '../almacenamiento/instantaneas-kv.js';
import type { DefinicionServicio, ErrorServicio } from './tipos.js';

type ConsultaDivisas = z.output<typeof esquemaConsultaDivisas>;
const ADMITIDAS = new Set<string>(monedasInternacionales);
const SIN_DATOS: ErrorServicio = { estado: 503, codigo: 'DATOS_NO_DISPONIBLES', mensaje: 'No hay tipos de cambio disponibles.' };

/** Redondeo a 6 cifras significativas: evita falsa precisión en tasas cruzadas. */
const redondear = (valor: number) => Number(valor.toPrecision(6));

export const servicioDivisas: DefinicionServicio<ConsultaDivisas> = {
  slug: 'divisas',
  unidades: 1,
  camposMinimos: ['moneda'],
  esquemaConsulta: esquemaConsultaDivisas,
  validar({ base, monedas }) {
    const noAdmitida = [base ?? 'EUR', ...(monedas ?? [])].find((m) => !ADMITIDAS.has(m));
    return noAdmitida
      ? { estado: 422, codigo: 'MONEDA_NO_ADMITIDA', mensaje: `La moneda ${noAdmitida} no está disponible en el mercado internacional.` }
      : null;
  },
  async resolver(consulta, { instantaneas, reloj }) {
    const bruta = await instantaneas.leer(claveInstantanea('divisas', 'internacional'));
    if (bruta === null) return SIN_DATOS;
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
