import {
  esquemaConsultaDeportes,
  esquemaConsultaPosicionesDeportes,
  esquemaInstantaneaDeportes,
  idsCompeticionesDeportes,
  type CompeticionDeportes,
  type InstantaneaDeportes,
} from '@maninhood/contratos';
import type { z } from 'zod';
import { evaluarFrescura } from '../almacenamiento/frescura.js';
import { claveInstantanea } from '../almacenamiento/instantaneas-kv.js';
import type { Dependencias } from '../dependencias.js';
import type { DefinicionServicio, ErrorServicio, ResultadoDatos } from './tipos.js';

type ConsultaDeportes = z.output<typeof esquemaConsultaDeportes>;
type ConsultaPosiciones = z.output<typeof esquemaConsultaPosicionesDeportes> & { campos?: undefined };

const SIN_DATOS: ErrorServicio = { estado: 503, codigo: 'DATOS_NO_DISPONIBLES', mensaje: 'No hay datos de deportes disponibles.' };
const FORMATO_DIA_CUBA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Havana', year: 'numeric', month: '2-digit', day: '2-digit' });
const diaEnCuba = (iso: string) => FORMATO_DIA_CUBA.format(new Date(iso));

interface Leida {
  competicion: CompeticionDeportes;
  instantanea: InstantaneaDeportes;
  desactualizado: boolean;
}

/** Una lectura de KV por competición; descarta lo corrupto o pasado del límite y lo dice en `avisos`. */
async function leerCompeticiones(ids: readonly CompeticionDeportes[], { instantaneas, reloj }: Dependencias, servicio: string, avisos: string[]): Promise<Leida[]> {
  const leidas = await Promise.all(
    ids.map(async (competicion): Promise<Leida | null> => {
      const bruta = await instantaneas.leer(claveInstantanea(servicio, competicion));
      if (bruta === null) return null;
      const analizada = esquemaInstantaneaDeportes.safeParse(bruta);
      if (!analizada.success) {
        console.error('Instantánea de deportes no válida', { competicion });
        return null;
      }
      const frescura = evaluarFrescura(analizada.data, reloj.ahora());
      if (!frescura.servible) {
        avisos.push(`${competicion}: los datos superan su límite de antigüedad y no se sirven.`);
        return null;
      }
      return { competicion, instantanea: analizada.data, desactualizado: frescura.desactualizado };
    }),
  );
  return leidas.flatMap((l) => (l ? [l] : []));
}

function metadatosDe(leidas: readonly Leida[], avisos: string[]): ResultadoDatos['metadatos'] {
  const fuentes = new Map(leidas.flatMap((l) => l.instantanea.fuentes).map((f) => [f.nombre, f]));
  for (const l of leidas) {
    if (l.desactualizado) avisos.push(`${l.competicion}: datos desactualizados; última actualización ${l.instantanea.fechaActualizacion}.`);
    if (l.instantanea.datos.coberturaParcial) avisos.push(`${l.competicion}: cobertura parcial; la fuente declara que faltan jornadas.`);
  }
  for (const f of fuentes.values()) avisos.push(`Datos de ${f.atribucion || f.nombre}: ${f.enlace}`);
  return {
    fuentes: [...fuentes.values()],
    fechaActualizacion: leidas.map((l) => l.instantanea.fechaActualizacion).sort().at(-1) as string,
    fechaCaducidad: leidas.map((l) => l.instantanea.fechaCaducidad).sort()[0] as string,
    desactualizado: leidas.some((l) => l.desactualizado),
    versionDatos: leidas.map((l) => `${l.competicion}:${l.instantanea.versionDatos}`).join('+'),
    advertencias: avisos,
  };
}

const servicioPosiciones: DefinicionServicio<ConsultaPosiciones> = {
  contrato: 'deportes',
  camposMinimos: ['competicion', 'puesto'],
  filtros: ['competicion', 'grupo'],
  esquemaConsulta: esquemaConsultaPosicionesDeportes,
  async resolver({ competicion, grupo, cantidad = 50, pagina = 1 }, deps, servicio) {
    const avisos: string[] = [];
    const [leida] = await leerCompeticiones([competicion], deps, servicio, avisos);
    if (!leida) return SIN_DATOS;
    const { datos } = leida.instantanea;
    // Rango dentro de su grupo según el orden que envía la fuente.
    const ordenadas = [...datos.posiciones].sort((a, b) => (a.grupo ?? '').localeCompare(b.grupo ?? '') || a.orden - b.orden);
    const contadorGrupo = new Map<string, number>();
    const filas = ordenadas.map((p) => {
      const puesto = (contadorGrupo.get(p.grupo ?? '') ?? 0) + 1;
      contadorGrupo.set(p.grupo ?? '', puesto);
      return {
        competicion,
        temporada: datos.temporada,
        grupo: p.grupo,
        puesto,
        equipo: p.equipo,
        jugados: p.jg + p.jp + (p.pe ?? 0),
        ganados: p.jg,
        perdidos: p.jp,
        empatados: p.pe,
        golesFavor: p.gf,
        golesContra: p.gc,
        puntos: datos.deporte === 'futbol' && p.pe !== null ? p.jg * 3 + p.pe : null,
      };
    });
    const filtradas = grupo ? filas.filter((f) => f.grupo === grupo) : filas;
    return {
      datos: filtradas.slice((pagina - 1) * cantidad, pagina * cantidad),
      metadatos: { ...metadatosDe([leida], avisos), paginacion: { pagina, cantidad, hayMas: pagina * cantidad < filtradas.length } },
    };
  },
};

/**
 * /v1/deportes: encuentros de las competiciones con instantánea vigente (una lectura de KV por competición, máximo
 * una por competición pedida). El marcador sale tal como lo guardó la ingesta: null si no hay, nunca 0-0.
 */
export const servicioDeportes: DefinicionServicio<ConsultaDeportes> = {
  contrato: 'deportes',
  camposMinimos: ['id', 'estado'],
  esquemaConsulta: esquemaConsultaDeportes,
  subrecursos: { posiciones: servicioPosiciones },
  async resolver({ competicion, fecha, estado, equipo, cantidad = 20, pagina = 1 }, deps, servicio) {
    const avisos: string[] = [];
    const leidas = await leerCompeticiones(competicion ? [competicion] : idsCompeticionesDeportes, deps, servicio, avisos);
    if (leidas.length === 0) return SIN_DATOS;
    if (!competicion) {
      for (const id of idsCompeticionesDeportes) if (!leidas.some((l) => l.competicion === id)) avisos.push(`${id}: sin datos disponibles ahora.`);
    }
    const filas = leidas
      .flatMap((l) =>
        l.instantanea.datos.encuentros.map((e) => ({
          id: e.id,
          competicion: l.competicion,
          deporte: l.instantanea.datos.deporte,
          temporada: l.instantanea.datos.temporada,
          fase: e.fase,
          fechaHoraUtc: e.fechaHoraUtc,
          local: e.local,
          visitante: e.visitante,
          marcador: e.marcador,
          estado: e.estado,
          detalle: e.detalle,
          estadio: e.estadio,
          actualizadoEn: l.instantanea.fechaActualizacion,
        })),
      )
      .filter((e) => (!estado || e.estado === estado) && (!equipo || e.local.codigo === equipo || e.visitante.codigo === equipo) && (!fecha || (e.fechaHoraUtc !== null && diaEnCuba(e.fechaHoraUtc) === fecha)))
      // Cronológico; los que no tienen hora van al final.
      .sort((a, b) => (a.fechaHoraUtc ?? '9').localeCompare(b.fechaHoraUtc ?? '9') || a.id.localeCompare(b.id));
    return {
      datos: filas.slice((pagina - 1) * cantidad, pagina * cantidad),
      metadatos: { ...metadatosDe(leidas, avisos), paginacion: { pagina, cantidad, hayMas: pagina * cantidad < filas.length } },
    };
  },
};
