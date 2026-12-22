import {
  claveGrupo,
  columnasDe,
  equiposBeisbolCubano,
  esquemaConsultaBeisbolCubano,
  esquemaConsultaJugadoresBeisbol,
  esquemaConsultaLideresBeisbol,
  esquemaInstantaneaBeisbol,
  type CodigoEquipo,
  type GrupoEstadisticas,
  type ParteBeisbol,
} from '@maninhood/contratos';
import type { z } from 'zod';
import { evaluarFrescura } from '../almacenamiento/frescura.js';
import { claveInstantanea } from '../almacenamiento/instantaneas-kv.js';
import type { Dependencias } from '../dependencias.js';
import { normalizar } from './texto.js';
import type { DefinicionServicio, ErrorServicio, ResultadoDatos } from './tipos.js';

/**
 * /v1/beisbol-cubano (posiciones), /lideres y /jugadores. Cada petición lee una o dos instantáneas pequeñas de KV
 * (`posiciones` y un grupo de estadísticas) que escribe la ingesta; nunca consulta a ZonaDeStrike ni a la federación.
 * Los datos pueden estar desactualizados (la temporada no siempre está en juego): se sirve la última versión
 * válida con su fecha real y el aviso, hasta que caduca su límite.
 */

const SIN_DATOS: ErrorServicio = { estado: 503, codigo: 'DATOS_NO_DISPONIBLES', mensaje: 'No hay datos del béisbol cubano disponibles.' };
const parametroNoValido = (mensaje: string): ErrorServicio => ({ estado: 400, codigo: 'PARAMETRO_NO_VALIDO', mensaje });
const nombreEquipo = (codigo: string | null) => (codigo ? (equiposBeisbolCubano[codigo as CodigoEquipo] ?? null) : null);

/** Mínimos para las tasas, inferidos de los umbrales que publica la federación (no hay regla oficial escrita). */
const CB_POR_JUEGO = 2.7;
const OUTS_LANZADOS_POR_JUEGO = 3;
const OUTS_DEFENDIDOS_POR_JUEGO = 18;
const RESPALDO_SIN_TABLA = { cb: 10, outs: 9, lances: 10 };
/** Las estadísticas por jugador salen de la tabla General de la federación, que suma la postemporada. */
const AVISO_POSTEMPORADA = 'Totales de la temporada: incluyen la postemporada (la sección «Mejores» de la federación cuenta solo la fase clasificatoria).';
const ESTADISTICA_POR_DEFECTO: Record<GrupoEstadisticas, string> = { bateo: 'ave', pitcheo: 'pcl', fildeo: 'ave' };

async function leerParte<P extends ParteBeisbol>(deps: Dependencias, servicio: string, parte: P) {
  const bruta = await deps.instantaneas.leer(claveInstantanea(servicio, parte));
  if (bruta === null) return null;
  const analizada = esquemaInstantaneaBeisbol[parte].safeParse(bruta);
  if (!analizada.success) {
    console.error('Instantánea de béisbol cubano no válida', { parte });
    return null;
  }
  const { datos, ...instantanea } = analizada.data;
  const frescura = evaluarFrescura(instantanea, deps.reloj.ahora());
  if (!frescura.servible) return null;
  return { datos: datos as z.output<(typeof esquemaInstantaneaBeisbol)[P]>['datos'], instantanea, frescura };
}

type Leida = NonNullable<Awaited<ReturnType<typeof leerParte>>>;

function metadatos(leida: Leida, extras: string[] = [], paginacion?: { pagina: number; cantidad: number; hayMas: boolean }): ResultadoDatos['metadatos'] {
  const { instantanea, frescura } = leida;
  const avisos = [...frescura.advertencias, ...extras];
  if (frescura.desactualizado) avisos.push(`Última actualización de la fuente: ${instantanea.fechaActualizacion}. La serie puede no estar en juego.`);
  for (const f of instantanea.fuentes) avisos.push(`${f.atribucion || f.nombre}. Más información: ${f.enlace}`);
  return {
    fuentes: instantanea.fuentes,
    fechaActualizacion: instantanea.fechaActualizacion,
    fechaCaducidad: instantanea.fechaCaducidad,
    desactualizado: frescura.desactualizado,
    versionDatos: instantanea.versionDatos,
    advertencias: avisos,
    ...(paginacion ? { paginacion } : {}),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// /v1/beisbol-cubano: posiciones

type ConsultaPosiciones = z.output<typeof esquemaConsultaBeisbolCubano>;

async function resolverPosiciones({ grupo, equipo }: ConsultaPosiciones, deps: Dependencias, servicio: string): Promise<ResultadoDatos | ErrorServicio> {
  const leida = await leerParte(deps, servicio, 'posiciones');
  if (!leida) return SIN_DATOS;
  const clave = grupo ? claveGrupo(grupo) : null;
  const filas = leida.datos.grupos
    .filter((g) => !clave || claveGrupo(g.titulo) === clave)
    .flatMap((g) => g.equipos.map((e, i) => ({ grupo: g.titulo, posicion: i + 1, equipoNombre: equiposBeisbolCubano[e.equipo], ...e })))
    .filter((f) => !equipo || f.equipo === equipo);
  const extras = [`Edición: ${leida.datos.edicion}. El orden de cada grupo es el que publica la fuente.`];
  if (clave && filas.length === 0 && !equipo) extras.push(`No hay un grupo «${grupo}» en la tabla actual.`);
  return { datos: filas, metadatos: metadatos(leida, extras) };
}

// ---------------------------------------------------------------------------------------------------------------
// /v1/beisbol-cubano/lideres

type ConsultaLideres = z.output<typeof esquemaConsultaLideresBeisbol>;
type Jugador = { id: string; nombre: string; equipo: string | null; posicion: string | null; estadisticas: Record<string, number | string | null> };

/**
 * Juegos de cada equipo sin tabla de posiciones (temporada terminada): el mayor JJ de sus jugadores en fildeo.
 * El mínimo entre equipos es la fase clasificatoria, porque los equipos sin postemporada no suman juegos extra.
 */
async function juegosDesdeFildeo(deps: Dependencias, servicio: string): Promise<number | null> {
  const fildeo = await leerParte(deps, servicio, 'fildeo');
  const porEquipo = new Map<string, number>();
  for (const j of (fildeo?.datos.jugadores ?? []) as Jugador[]) {
    const jj = j.estadisticas.jj;
    if (j.equipo && typeof jj === 'number') porEquipo.set(j.equipo, Math.max(porEquipo.get(j.equipo) ?? 0, jj));
  }
  return porEquipo.size > 1 ? Math.min(...porEquipo.values()) : null;
}

/** Mínimos de las tasas según los juegos del equipo que menos ha jugado (tabla o, sin ella, fildeo); si no, valores fijos. */
async function minimos(deps: Dependencias, servicio: string, categoria: GrupoEstadisticas) {
  const posiciones = await leerParte(deps, servicio, 'posiciones');
  const jugados = posiciones?.datos.grupos.flatMap((g) => g.equipos.map((e) => e.jj)) ?? [];
  const juegos = jugados.length > 0 ? Math.min(...jugados) : await juegosDesdeFildeo(deps, servicio);
  const aviso =
    juegos === null
      ? 'Sin tabla de posiciones: los mínimos de las tasas son valores fijos de respaldo.'
      : `Mínimos de las tasas (inferidos, no oficiales) con ${juegos} juegos del equipo que menos ha jugado.`;
  const cumple = (j: Jugador): boolean => {
    const e = j.estadisticas;
    if (categoria === 'bateo') return (e.cb as number | null) !== null && (e.cb as number) >= (juegos === null ? RESPALDO_SIN_TABLA.cb : Math.round(CB_POR_JUEGO * juegos));
    if (categoria === 'pitcheo') return (e.outs as number | null) !== null && (e.outs as number) >= (juegos === null ? RESPALDO_SIN_TABLA.outs : OUTS_LANZADOS_POR_JUEGO * juegos);
    if (juegos === null) return (e.tl as number | null) !== null && (e.tl as number) >= RESPALDO_SIN_TABLA.lances;
    const porJuego = j.posicion === 'P' ? OUTS_LANZADOS_POR_JUEGO : OUTS_DEFENDIDOS_POR_JUEGO;
    return (e.outs as number | null) !== null && (e.outs as number) >= porJuego * juegos;
  };
  return { cumple, aviso };
}

async function resolverLideres(consulta: ConsultaLideres, deps: Dependencias, servicio: string): Promise<ResultadoDatos | ErrorServicio> {
  const { categoria, equipo, cantidad = 10 } = consulta;
  const estadistica = consulta.estadistica ?? ESTADISTICA_POR_DEFECTO[categoria];
  const columna = columnasDe(categoria)[estadistica];
  if (!columna || columna.texto) return parametroNoValido(`La estadística «${estadistica}» no está disponible en ${categoria}.`);
  const leida = await leerParte(deps, servicio, categoria);
  if (!leida) return SIN_DATOS;
  const exigir = consulta.calificados !== false && columna.tasa === true;
  const { cumple, aviso } = columna.tasa ? await minimos(deps, servicio, categoria) : { cumple: () => true, aviso: null };

  const candidatos = (leida.datos.jugadores as Jugador[])
    .filter((j) => (!equipo || j.equipo === equipo) && typeof j.estadisticas[estadistica] === 'number')
    .map((j) => ({ j, valor: j.estadisticas[estadistica] as number, calificado: !columna.tasa || cumple(j) }))
    .filter((c) => !exigir || c.calificado)
    .sort((a, b) => (columna.menor ? a.valor - b.valor : b.valor - a.valor) || a.j.nombre.localeCompare(b.j.nombre, 'es'));
  // Los empates comparten lugar (1, 1, 3) y se incluyen todos los empatados en el último puesto.
  const lideres: { lugar: number; id: string; nombre: string; equipo: string | null; posicion: string | null; valor: number; calificado: boolean }[] = [];
  candidatos.forEach((c, i) => {
    const previo = candidatos[i - 1];
    const lugar = previo && previo.valor === c.valor ? (lideres[i - 1]?.lugar ?? i + 1) : i + 1;
    if (lugar <= cantidad) lideres.push({ lugar, id: c.j.id, nombre: c.j.nombre, equipo: c.j.equipo, posicion: c.j.posicion, valor: c.valor, calificado: c.calificado });
  });
  const extras = [`${columna.nombre} (${categoria}): ${columna.menor ? 'menor' : 'mayor'} es mejor.`, AVISO_POSTEMPORADA];
  if (aviso) extras.push(aviso);
  if (columna.tasa && !exigir) extras.push('Se incluyen jugadores que no cumplen el mínimo de participación (calificados=false).');
  return { datos: lideres, metadatos: metadatos(leida, extras) };
}

// ---------------------------------------------------------------------------------------------------------------
// /v1/beisbol-cubano/jugadores

type ConsultaJugadores = z.output<typeof esquemaConsultaJugadoresBeisbol>;

async function resolverJugadores(consulta: ConsultaJugadores, deps: Dependencias, servicio: string): Promise<ResultadoDatos | ErrorServicio> {
  const { grupo, equipo, posicion, q, orden, sentido, cantidad = 20, pagina = 1 } = consulta;
  const leida = await leerParte(deps, servicio, grupo);
  if (!leida) return SIN_DATOS;
  const aguja = q ? normalizar(q) : null;
  const filtrados = (leida.datos.jugadores as Jugador[]).filter(
    (j) => (!equipo || j.equipo === equipo) && (!posicion || j.posicion === posicion) && (!aguja || normalizar(j.nombre).includes(aguja)),
  );
  if (orden) {
    const factor = (sentido ?? 'desc') === 'desc' ? -1 : 1;
    // Sin dato, al final en cualquier sentido.
    filtrados.sort((a, b) => {
      const x = a.estadisticas[orden];
      const y = b.estadisticas[orden];
      if (typeof x !== 'number' || typeof y !== 'number') return typeof x === 'number' ? -1 : typeof y === 'number' ? 1 : a.nombre.localeCompare(b.nombre, 'es');
      return (x - y) * factor || a.nombre.localeCompare(b.nombre, 'es');
    });
  } else {
    filtrados.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es') * (sentido === 'desc' ? -1 : 1));
  }
  const pagina_ = filtrados.slice((pagina - 1) * cantidad, pagina * cantidad);
  return {
    datos: pagina_.map((j) => ({ id: j.id, nombre: j.nombre, equipo: j.equipo, equipoNombre: nombreEquipo(j.equipo), posicion: j.posicion, grupo, estadisticas: j.estadisticas })),
    metadatos: metadatos(leida, [AVISO_POSTEMPORADA, 'En `outs` las entradas se guardan como outs (3.2 entradas = 11 outs). null = la fuente no publica el dato.'], { pagina, cantidad, hayMas: pagina * cantidad < filtrados.length }),
  };
}

const servicioLideres: DefinicionServicio<ConsultaLideres> = {
  contrato: 'beisbol-cubano',
  camposMinimos: ['id', 'valor'],
  filtros: ['categoria', 'estadistica', 'equipo', 'calificados'],
  esquemaConsulta: esquemaConsultaLideresBeisbol,
  validar({ categoria, estadistica }) {
    if (!estadistica) return null;
    const columna = columnasDe(categoria)[estadistica];
    return !columna || columna.texto ? parametroNoValido(`La estadística «${estadistica}» no está disponible en ${categoria}.`) : null;
  },
  resolver: resolverLideres,
};

const servicioJugadores: DefinicionServicio<ConsultaJugadores> = {
  contrato: 'beisbol-cubano',
  camposMinimos: ['id'],
  filtros: ['grupo', 'equipo', 'posicion', 'q', 'orden', 'sentido'],
  esquemaConsulta: esquemaConsultaJugadoresBeisbol,
  validar: ({ grupo, orden }) => (orden && !columnasDe(grupo)[orden] ? parametroNoValido(`La estadística «${orden}» no existe en ${grupo}.`) : null),
  resolver: resolverJugadores,
};

export const servicioBeisbolCubano: DefinicionServicio<ConsultaPosiciones> = {
  contrato: 'beisbol-cubano',
  camposMinimos: ['equipo'],
  esquemaConsulta: esquemaConsultaBeisbolCubano,
  subrecursos: { lideres: servicioLideres, jugadores: servicioJugadores },
  resolver: resolverPosiciones,
};
