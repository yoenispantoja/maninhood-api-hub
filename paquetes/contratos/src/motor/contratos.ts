import type { z } from 'zod';
import type { CodigoError } from '../errores.ts';
import { esquemaConsultaDivisas, esquemaDatosDivisas } from '../servicios/divisas.ts';
import { esquemaConsultaEfemerides, esquemaDatosEfemerides } from '../servicios/efemerides.ts';
import { esquemaConsultaHora, esquemaConsultaZonasHora, esquemaDatosHora, esquemaDatosZonasHora } from '../servicios/hora.ts';
import { esquemaConsultaCiudades, esquemaDatosCiudades } from '../servicios/ciudades.ts';
import { esquemaConsultaCodigosPostales, esquemaDatosCodigosPostales } from '../servicios/codigos-postales.ts';
import { esquemaConsultaPaises, esquemaDatosPaises } from '../servicios/paises.ts';
import { esquemaConsultaNoticias, esquemaDatosNoticias } from '../servicios/noticias.ts';
import { esquemaConsultaNoticiasDeportes, esquemaDatosNoticiasDeportes } from '../servicios/noticias-deportes.ts';
import { esquemaConsultaTiempo, esquemaDatosTiempo } from '../servicios/tiempo.ts';
import { esquemaConsultaApagones, esquemaDatosApagones } from '../servicios/apagones.ts';
import { esquemaConsultaHoroscopo, esquemaDatosHoroscopo } from '../servicios/horoscopo.ts';
import { esquemaConsultaMarcadores, esquemaDatosMarcadores } from '../servicios/marcadores.ts';
import {
  esquemaConsultaBeisbolCubano,
  esquemaConsultaJugadoresBeisbol,
  esquemaConsultaLideresBeisbol,
  esquemaDatosBeisbolCubano,
  esquemaDatosJugadoresBeisbol,
  esquemaDatosLideresBeisbol,
} from '../servicios/beisbol-cubano.ts';

/**
 * Contratos implementados en código. Una ficha referencia uno por su id; sin
 * contrato registrado la ficha puede existir como borrador, pero no pasar a pruebas.
 */
export interface ContratoServicio {
  consulta: z.ZodObject;
  datos: z.ZodType;
  errores422: CodigoError[];
  /** Rutas colgadas del servicio (/v1/{servicio}/{recurso}), documentadas con él. */
  subrecursos?: Readonly<Record<string, Omit<ContratoServicio, 'subrecursos'> & { resumen: string }>>;
}

/** Parámetros siempre disponibles cuando el contrato los admite (no son «filtros»). */
export const parametrosComunes = ['campos', 'cantidad', 'pagina'] as const;

export const contratosServicio: Readonly<Record<string, ContratoServicio>> = {
  hora: {
    consulta: esquemaConsultaHora,
    datos: esquemaDatosHora,
    errores422: ['ZONA_NO_ADMITIDA'],
    subrecursos: { zonas: { resumen: 'Zonas horarias disponibles', consulta: esquemaConsultaZonasHora, datos: esquemaDatosZonasHora, errores422: ['ZONA_NO_ADMITIDA'] } },
  },
  ciudades: { consulta: esquemaConsultaCiudades, datos: esquemaDatosCiudades, errores422: [] },
  'codigos-postales': { consulta: esquemaConsultaCodigosPostales, datos: esquemaDatosCodigosPostales, errores422: [] },
  paises: { consulta: esquemaConsultaPaises, datos: esquemaDatosPaises, errores422: [] },
  efemerides: { consulta: esquemaConsultaEfemerides, datos: esquemaDatosEfemerides, errores422: ['FECHA_NO_ADMITIDA'] },
  divisas: { consulta: esquemaConsultaDivisas, datos: esquemaDatosDivisas, errores422: ['MONEDA_NO_ADMITIDA'] },
  noticias: { consulta: esquemaConsultaNoticias, datos: esquemaDatosNoticias, errores422: [] },
  'noticias-deportes': { consulta: esquemaConsultaNoticiasDeportes, datos: esquemaDatosNoticiasDeportes, errores422: [] },
  tiempo: { consulta: esquemaConsultaTiempo, datos: esquemaDatosTiempo, errores422: ['CIUDAD_NO_ADMITIDA'] },
  apagones: { consulta: esquemaConsultaApagones, datos: esquemaDatosApagones, errores422: ['FECHA_NO_ADMITIDA'] },
  horoscopo: { consulta: esquemaConsultaHoroscopo, datos: esquemaDatosHoroscopo, errores422: ['FECHA_NO_ADMITIDA'] },
  marcadores: { consulta: esquemaConsultaMarcadores, datos: esquemaDatosMarcadores, errores422: ['FECHA_NO_ADMITIDA'] },
  'beisbol-cubano': {
    consulta: esquemaConsultaBeisbolCubano,
    datos: esquemaDatosBeisbolCubano,
    errores422: [],
    subrecursos: {
      lideres: { resumen: 'Líderes de la temporada por estadística', consulta: esquemaConsultaLideresBeisbol, datos: esquemaDatosLideresBeisbol, errores422: [] },
      jugadores: { resumen: 'Estadísticas de bateo, pitcheo y fildeo por jugador', consulta: esquemaConsultaJugadoresBeisbol, datos: esquemaDatosJugadoresBeisbol, errores422: [] },
    },
  },
};

/** Filtros que un contrato ofrece (sus parámetros menos los comunes). */
export function filtrosDelContrato(id: string): string[] {
  const contrato = contratosServicio[id];
  if (!contrato) return [];
  return Object.keys(contrato.consulta.shape).filter((p) => !(parametrosComunes as readonly string[]).includes(p));
}
