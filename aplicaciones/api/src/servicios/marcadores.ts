import {
  HORAS_DESACTUALIZADA_EN_REPOSO,
  MAX_DIAS_VENTANA,
  MINUTOS_DESACTUALIZADA_EN_JUEGO,
  SEGMENTO_MARCADORES,
  competicionesMarcadores,
  esquemaConsultaMarcadores,
  esquemaInstantaneaMarcadores,
  estadoEfectivoMarcador,
  idsCompeticionesMarcadores,
  type Cobertura,
  type CompeticionMarcadores,
} from '@maninhood/contratos';
import type { z } from 'zod';
import { evaluarFrescura } from '../almacenamiento/frescura.js';
import { claveInstantanea } from '../almacenamiento/instantaneas-kv.js';
import { normalizar } from './texto.js';
import type { DefinicionServicio, ErrorServicio } from './tipos.js';

type ConsultaMarcadores = z.output<typeof esquemaConsultaMarcadores>;

const SIN_DATOS: ErrorServicio = { estado: 503, codigo: 'DATOS_NO_DISPONIBLES', mensaje: 'No hay marcadores disponibles.' };
const FORMATO_DIA_CUBA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Havana', year: 'numeric', month: '2-digit', day: '2-digit' });
const diaEnCuba = (ms: number) => FORMATO_DIA_CUBA.format(new Date(ms));
const NOMBRE_ORIGEN = { openligadb: 'OpenLigaDB', balldontlie: 'balldontlie' } as const;
const DIA_MS = 86_400_000;

const fechaValida = (texto: string) => new Date(`${texto}T00:00:00Z`).toISOString().slice(0, 10) === texto;
const rechazo = (mensaje: string): ErrorServicio => ({ estado: 422, codigo: 'FECHA_NO_ADMITIDA', mensaje });

/** Cobertura y frescura por competición pedida: lo que la instantánea sabe, sin inventar nada. */
function coberturaDe(ids: readonly CompeticionMarcadores[], estados: Map<string, string>, enJuego: Set<string>, ahoraMs: number): Cobertura[] {
  return ids.map((id) => {
    const { nombre, origen } = competicionesMarcadores[id];
    const verificado = estados.get(id);
    if (!verificado) return { id, nombre, estado: 'sin_datos', actualizadoEn: null, fuente: NOMBRE_ORIGEN[origen] };
    const limite = enJuego.has(id) ? MINUTOS_DESACTUALIZADA_EN_JUEGO * 60_000 : HORAS_DESACTUALIZADA_EN_REPOSO * 3_600_000;
    return { id, nombre, estado: ahoraMs - Date.parse(verificado) > limite ? 'desactualizada' : 'al_dia', actualizadoEn: verificado, fuente: NOMBRE_ORIGEN[origen] };
  });
}

/**
 * /v1/marcadores: una sola lectura de KV (instantánea `partidos`). El estado se calcula al servir con el reloj
 * (ver estadoEfectivoMarcador) y el marcador sale como lo guardó el colector: null si se desconoce, nunca 0-0.
 * Sin filtros de fecha ni estado: primero lo que se juega ahora, luego los de hoy y luego los últimos resultados.
 */
export const servicioMarcadores: DefinicionServicio<ConsultaMarcadores> = {
  contrato: 'marcadores',
  camposMinimos: ['id', 'estado'],
  esquemaConsulta: esquemaConsultaMarcadores,
  validar({ fecha, desde, hasta }) {
    if (fecha && (desde || hasta)) return rechazo('Usa fecha o bien desde/hasta, no ambos.');
    if (hasta && !desde) return rechazo('hasta requiere desde.');
    for (const dia of [fecha, desde, hasta]) if (dia && !fechaValida(dia)) return rechazo('La fecha no es un día válido (AAAA-MM-DD).');
    if (desde) {
      const dias = ((hasta ? Date.parse(hasta) : Date.parse(desde)) - Date.parse(desde)) / DIA_MS + 1;
      if (dias < 1) return rechazo('desde no puede ser posterior a hasta.');
      if (dias > MAX_DIAS_VENTANA) return rechazo(`La ventana admite como máximo ${MAX_DIAS_VENTANA} días.`);
    }
    return null;
  },
  async resolver({ deporte, competicion, estado, fecha, desde, hasta, equipo, cantidad = 20, pagina = 1 }, { instantaneas, reloj }, servicio) {
    const bruta = await instantaneas.leer(claveInstantanea(servicio, SEGMENTO_MARCADORES));
    if (bruta === null) return SIN_DATOS;
    const analizada = esquemaInstantaneaMarcadores.safeParse(bruta);
    if (!analizada.success) {
      console.error('Instantánea de marcadores no válida');
      return SIN_DATOS;
    }
    const { datos, ...instantanea } = analizada.data;
    const ahora = reloj.ahora();
    const frescura = evaluarFrescura(instantanea, ahora);
    if (!frescura.servible) return SIN_DATOS;
    const ahoraMs = ahora.getTime();
    const hoy = diaEnCuba(ahoraMs);

    const ids = idsCompeticionesMarcadores.filter((id) => (!competicion || id === competicion) && (!deporte || competicionesMarcadores[id].deporte === deporte));
    const permitidas = new Set<string>(ids);
    const aguja = equipo ? normalizar(equipo) : null;
    const filas = datos.partidos
      .filter((p) => permitidas.has(p.competicion))
      .map((p) => {
        const estadoActual = estadoEfectivoMarcador(p, ahoraMs);
        return {
          p,
          estado: estadoActual,
          dia: p.fechaHoraUtc ? diaEnCuba(Date.parse(p.fechaHoraUtc)) : null,
          visible: estadoActual === 'final' || estadoActual === 'en_juego' || estadoActual === 'sin_resultado',
        };
      });
    const enJuego = new Set(filas.filter((f) => f.estado === 'en_juego').map((f) => f.p.competicion));

    const [inicio, fin] = fecha ? [fecha, fecha] : desde ? [desde, hasta ?? desde] : [null, null];
    const porDefecto = !inicio && !estado;
    const elegidas = filas.filter((f) => {
      if (estado && f.estado !== estado) return false;
      if (inicio && fin && (f.dia === null || f.dia < inicio || f.dia > fin)) return false;
      if (aguja && ![f.p.local, f.p.visitante].some((e) => normalizar(e.nombre).includes(aguja) || (e.abreviatura !== null && normalizar(e.abreviatura) === aguja))) return false;
      // Por defecto: lo de ahora, lo de hoy y lo ya jugado; el calendario futuro se pide con fecha o estado.
      return !porDefecto || f.estado === 'en_juego' || f.dia === hoy || f.visible;
    });
    const hora = (f: (typeof filas)[number]) => f.p.fechaHoraUtc ?? '9';
    const grupo = (f: (typeof filas)[number]) => (f.estado === 'en_juego' ? 0 : f.dia === hoy ? 1 : 2);
    const descendente = estado === 'final' || estado === 'sin_resultado';
    elegidas.sort((a, b) => {
      if (porDefecto) return grupo(a) - grupo(b) || (grupo(a) === 2 ? hora(b).localeCompare(hora(a)) : hora(a).localeCompare(hora(b))) || a.p.id.localeCompare(b.p.id);
      return (descendente ? hora(b).localeCompare(hora(a)) : hora(a).localeCompare(hora(b))) || a.p.id.localeCompare(b.p.id);
    });

    const avisos = [...frescura.advertencias, 'Los marcadores proceden de fuentes voluntarias o de terceros y pueden retrasarse: no son tiempo real ni resultados oficiales. «en_juego» se deduce de la hora de inicio.'];
    const cobertura = coberturaDe(ids, new Map(datos.competiciones.map((c) => [c.id, c.verificadoEn])), enJuego, ahoraMs);
    for (const c of cobertura) {
      if (c.estado === 'sin_datos') avisos.push(`${c.nombre}: sin datos disponibles ahora.`);
      else if (c.estado === 'desactualizada') avisos.push(`${c.nombre}: datos desactualizados; última verificación ${c.actualizadoEn}.`);
    }
    if (elegidas.some((f) => f.estado === 'sin_resultado')) avisos.push('Hay partidos «sin_resultado»: pasó el tiempo previsto y la fuente no publica su resultado.');
    for (const f of instantanea.fuentes) avisos.push(`${f.atribucion || f.nombre}. Más información: ${f.enlace}`);
    if (datos.partidos.some((p) => competicionesMarcadores[p.competicion].origen === 'openligadb')) {
      avisos.push('Los datos derivados de OpenLigaDB que ofrece este servicio se ofrecen bajo la licencia ODbL 1.0 (compartir igual).');
    }

    const publicos = elegidas.slice((pagina - 1) * cantidad, pagina * cantidad).map(({ p, estado: e }) => ({
      id: p.id,
      deporte: competicionesMarcadores[p.competicion].deporte,
      competicion: p.competicion,
      fase: p.fase,
      fechaHoraUtc: p.fechaHoraUtc,
      local: p.local,
      visitante: p.visitante,
      marcador: e === 'programado' || e === 'aplazado' ? null : p.marcador,
      estado: e,
      actualizadoEn: p.actualizadoFuente ?? instantanea.fechaActualizacion,
    }));
    return {
      datos: publicos,
      metadatos: {
        fuentes: instantanea.fuentes,
        fechaActualizacion: instantanea.fechaActualizacion,
        fechaCaducidad: instantanea.fechaCaducidad,
        desactualizado: frescura.desactualizado || cobertura.some((c) => c.estado === 'desactualizada'),
        versionDatos: instantanea.versionDatos,
        advertencias: avisos,
        cobertura,
        paginacion: { pagina, cantidad, hayMas: pagina * cantidad < elegidas.length },
      },
    };
  },
};
