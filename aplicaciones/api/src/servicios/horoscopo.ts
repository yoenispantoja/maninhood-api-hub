import {
  AVISO_HOROSCOPO,
  DIAS_ADELANTE_HOROSCOPO,
  DIAS_ATRAS_HOROSCOPO,
  esquemaConsultaHoroscopo,
  signosHoroscopo,
  type Horoscopo,
} from '@maninhood/contratos';
import type { z } from 'zod';
import { AMOR, ANIMO, APERTURAS, CIERRES, COLORES, CONSEJOS, NUCLEOS, TRABAJO, VERSION_BANCO } from './datos/horoscopo-fragmentos.js';
import type { DefinicionServicio } from './tipos.js';

type ConsultaHoroscopo = z.output<typeof esquemaConsultaHoroscopo>;
type Signo = (typeof signosHoroscopo)[number];

const MS_DIA = 86_400_000;

const SIGNOS: Readonly<Record<Signo, Pick<Horoscopo, 'nombre' | 'simbolo' | 'fechas' | 'elemento'>>> = {
  aries: { nombre: 'Aries', simbolo: '♈', fechas: '21 de marzo – 19 de abril', elemento: 'fuego' },
  tauro: { nombre: 'Tauro', simbolo: '♉', fechas: '20 de abril – 20 de mayo', elemento: 'tierra' },
  geminis: { nombre: 'Géminis', simbolo: '♊', fechas: '21 de mayo – 20 de junio', elemento: 'aire' },
  cancer: { nombre: 'Cáncer', simbolo: '♋', fechas: '21 de junio – 22 de julio', elemento: 'agua' },
  leo: { nombre: 'Leo', simbolo: '♌', fechas: '23 de julio – 22 de agosto', elemento: 'fuego' },
  virgo: { nombre: 'Virgo', simbolo: '♍', fechas: '23 de agosto – 22 de septiembre', elemento: 'tierra' },
  libra: { nombre: 'Libra', simbolo: '♎', fechas: '23 de septiembre – 22 de octubre', elemento: 'aire' },
  escorpio: { nombre: 'Escorpio', simbolo: '♏', fechas: '23 de octubre – 21 de noviembre', elemento: 'agua' },
  sagitario: { nombre: 'Sagitario', simbolo: '♐', fechas: '22 de noviembre – 21 de diciembre', elemento: 'fuego' },
  capricornio: { nombre: 'Capricornio', simbolo: '♑', fechas: '22 de diciembre – 19 de enero', elemento: 'tierra' },
  acuario: { nombre: 'Acuario', simbolo: '♒', fechas: '20 de enero – 18 de febrero', elemento: 'aire' },
  piscis: { nombre: 'Piscis', simbolo: '♓', fechas: '19 de febrero – 20 de marzo', elemento: 'agua' },
};

/**
 * Cómo se elige cada fragmento: índice = (día · a + signo · b + c) mod n, con n primo > 11 (el
 * tamaño de la lista, que `horoscopo.test.ts` exige). Eso garantiza SIN azar que:
 *  - en un mismo día los doce signos reciben doce fragmentos distintos en cada lista (b ≠ 0 y
 *    la diferencia entre signos es menor que n);
 *  - de un día al siguiente cambia el fragmento de cada lista (a ≠ 0);
 *  - un signo no repite el texto completo hasta pasados n₁·n₂·n₃ días (teorema chino del resto).
 * Los multiplicadores son números pequeños y distintos por lista para que no se note el patrón.
 */
interface Parametros {
  lista: readonly string[];
  a: number;
  b: number;
  c: number;
}
export const PARAMETROS = {
  apertura: { lista: APERTURAS, a: 5, b: 3, c: 2 },
  nucleo: { lista: NUCLEOS, a: 7, b: 5, c: 4 },
  cierre: { lista: CIERRES, a: 9, b: 7, c: 1 },
  amor: { lista: AMOR, a: 5, b: 4, c: 3 },
  trabajo: { lista: TRABAJO, a: 6, b: 5, c: 1 },
  animo: { lista: ANIMO, a: 4, b: 7, c: 6 },
  consejo: { lista: CONSEJOS, a: 3, b: 5, c: 9 },
  color: { lista: COLORES, a: 3, b: 2, c: 5 },
} as const satisfies Record<string, Parametros>;

const elegir = ({ lista, a, b, c }: Parametros, dia: number, signo: number): string => lista[(dia * a + signo * b + c) % lista.length] ?? '';

/** Número de día desde 1970-01-01 (UTC) de una fecha AAAA-MM-DD ya validada. */
export const numeroDeDia = (fecha: string): number => Math.floor(Date.parse(`${fecha}T00:00:00Z`) / MS_DIA);

/** Fragmentos elegidos para un signo y un día, por lista (la prueba los compara de uno en uno). */
export function fragmentosDelDia(indiceSigno: number, dia: number): Record<keyof typeof PARAMETROS, string> {
  return Object.fromEntries(Object.entries(PARAMETROS).map(([nombre, p]) => [nombre, elegir(p, dia, indiceSigno)])) as Record<keyof typeof PARAMETROS, string>;
}

export function componerHoroscopo(signo: Signo, fecha: string): Horoscopo {
  const f = fragmentosDelDia(signosHoroscopo.indexOf(signo), numeroDeDia(fecha));
  return {
    signo,
    ...SIGNOS[signo],
    fecha,
    texto: `${f.apertura} ${f.nucleo} ${f.cierre}`,
    amor: f.amor,
    trabajo: f.trabajo,
    animo: f.animo,
    consejo: f.consejo,
    color: f.color,
  };
}

/** Día de hoy en Cuba (AAAA-MM-DD). */
const hoyEnCuba = (ahora: Date): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Havana', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);

const FUENTES = [
  {
    nombre: 'ManinHood',
    enlace: 'https://maninhood-api-hub.pages.dev/',
    atribucion: 'Textos de redacción propia de ManinHood, compuestos con fragmentos del proyecto. No los escribe un astrólogo.',
  },
];

export const servicioHoroscopo: DefinicionServicio<ConsultaHoroscopo> = {
  contrato: 'horoscopo',
  camposMinimos: ['signo'],
  esquemaConsulta: esquemaConsultaHoroscopo,
  validar({ fecha }, ahora) {
    if (!fecha) return null;
    const real = new Date(`${fecha}T00:00:00Z`);
    if (Number.isNaN(real.getTime()) || real.toISOString().slice(0, 10) !== fecha) {
      return { estado: 422, codigo: 'FECHA_NO_ADMITIDA', mensaje: 'La fecha no es un día válido (AAAA-MM-DD).' };
    }
    const distancia = numeroDeDia(fecha) - numeroDeDia(hoyEnCuba(ahora));
    return distancia < -DIAS_ATRAS_HOROSCOPO || distancia > DIAS_ADELANTE_HOROSCOPO
      ? { estado: 422, codigo: 'FECHA_NO_ADMITIDA', mensaje: `Solo se admiten fechas desde ${DIAS_ATRAS_HOROSCOPO} días atrás hasta ${DIAS_ADELANTE_HOROSCOPO} día después de hoy (hora de Cuba).` }
      : null;
  },
  async resolver({ signo, fecha }, { reloj }) {
    const ahora = reloj.ahora();
    const dia = fecha ?? hoyEnCuba(ahora);
    return {
      datos: (signo ? [signo] : signosHoroscopo).map((s) => componerHoroscopo(s, dia)),
      metadatos: {
        fuentes: FUENTES,
        fechaActualizacion: ahora.toISOString(),
        // El texto de un día no cambia: solo caduca la respuesta de «hoy» al llegar el día siguiente.
        fechaCaducidad: new Date(ahora.getTime() + MS_DIA).toISOString(),
        desactualizado: false,
        versionDatos: `banco-${VERSION_BANCO}-${dia}`,
        advertencias: [AVISO_HOROSCOPO],
      },
    };
  },
};
