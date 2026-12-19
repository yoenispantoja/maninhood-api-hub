import {
  ANTIGUEDAD_MAXIMA_TIEMPO_HORAS,
  VIGENCIA_TIEMPO_HORAS,
  ciudadesTiempo,
  esquemaConsultaTiempo,
  esquemaInstantaneaTiempo,
  type CiudadTiempo,
} from '@maninhood/contratos';
import type { z } from 'zod';
import { evaluarFrescura } from '../almacenamiento/frescura.js';
import { claveInstantanea } from '../almacenamiento/instantaneas-kv.js';
import type { DefinicionServicio, ErrorServicio } from './tipos.js';

type ConsultaTiempo = z.output<typeof esquemaConsultaTiempo>;
const SIN_DATOS: ErrorServicio = { estado: 503, codigo: 'DATOS_NO_DISPONIBLES', mensaje: 'No hay pronósticos disponibles.' };
const HORA_MS = 3_600_000;
const CATALOGO = new Map<string, (typeof ciudadesTiempo)[number]>(ciudadesTiempo.map((c) => [c.id, c]));

/** °C → °F entero y mm → pulgadas con dos decimales: la conversión es local, el proveedor siempre da métricas. */
const aFahrenheit = (c: number) => Math.round(c * 1.8 + 32);
const aPulgadas = (mm: number) => Math.round((mm / 25.4) * 100) / 100;

/**
 * Estado de una ciudad por la hora de actualización del modelo (no por cuándo la
 * leímos): fresco hasta 6 h, desactualizado hasta 24 h y, pasado eso, no disponible.
 */
export function estadoCiudad(actualizadoEn: string, ahora: Date): 'fresco' | 'desactualizado' | 'no_disponible' {
  const edad = ahora.getTime() - Date.parse(actualizadoEn);
  if (edad > ANTIGUEDAD_MAXIMA_TIEMPO_HORAS * HORA_MS) return 'no_disponible';
  return edad > VIGENCIA_TIEMPO_HORAS * HORA_MS ? 'desactualizado' : 'fresco';
}

function pronosticos(ciudad: CiudadTiempo, consulta: ConsultaTiempo, ahora: Date): Record<string, unknown>[] {
  const info = CATALOGO.get(ciudad.ciudadId);
  if (!info) return [];
  const imperial = consulta.unidades === 'imperiales';
  const estado = estadoCiudad(ciudad.actualizadoEn, ahora);
  if (estado === 'no_disponible') return [{ ciudadId: info.id, ciudad: info.nombre, pais: info.pais, dia: 1, estado }];
  const temp = (c: number) => (imperial ? aFahrenheit(c) : c);
  const lluvia = (mm: number) => (imperial ? aPulgadas(mm) : mm);
  return ciudad.dias.slice(0, consulta.dias ?? 1).map((d, i) => ({
    ciudadId: info.id,
    ciudad: info.nombre,
    pais: info.pais,
    dia: i + 1,
    desde: d.desde,
    hasta: d.hasta,
    minima: temp(d.minima),
    maxima: temp(d.maxima),
    lluvia: lluvia(d.lluviaMm),
    simbolo: d.simbolo,
    descripcion: d.descripcion,
    unidades: imperial ? 'imperiales' : 'metricas',
    estado,
    actualizadoEn: ciudad.actualizadoEn,
    // Los 24 puntos pesan: solo salen si el consumidor pide el campo (ver `resolver`).
    horas: d.horas.map((h, n) => ({ hora: new Date(Date.parse(d.desde) + n * HORA_MS).toISOString(), temperatura: temp(h.temperatura), lluvia: lluvia(h.lluviaMm), simbolo: h.simbolo })),
  }));
}

export const servicioTiempo: DefinicionServicio<ConsultaTiempo> = {
  contrato: 'tiempo',
  camposMinimos: ['ciudadId', 'dia'],
  esquemaConsulta: esquemaConsultaTiempo,
  validar({ ciudadId }) {
    return ciudadId && !CATALOGO.has(ciudadId)
      ? { estado: 422, codigo: 'CIUDAD_NO_ADMITIDA', mensaje: `La ciudad ${ciudadId} no está en el catálogo (${ciudadesTiempo.map((c) => c.id).join(', ')}).` }
      : null;
  },
  async resolver(consulta, { instantaneas, reloj }, servicio) {
    const bruta = await instantaneas.leer(claveInstantanea(servicio, 'ciudades'));
    if (bruta === null) return SIN_DATOS;
    const analizada = esquemaInstantaneaTiempo.safeParse(bruta);
    if (!analizada.success) {
      console.error('Instantánea de tiempo no válida');
      return SIN_DATOS;
    }
    const { datos: publicacion, ...instantanea } = analizada.data;
    const ahora = reloj.ahora();
    const frescura = evaluarFrescura(instantanea, ahora);
    if (!frescura.servible) return SIN_DATOS;

    const advertencias = [...frescura.advertencias];
    const ids = consulta.ciudadId ? [consulta.ciudadId] : ciudadesTiempo.map((c) => c.id);
    const datos = ids.flatMap((id) => {
      const ciudad = publicacion.ciudades.find((c) => c.ciudadId === id);
      if (!ciudad) {
        const info = CATALOGO.get(id);
        advertencias.push(`Sin pronóstico verificado para ${info?.nombre ?? id}.`);
        return info ? [{ ciudadId: info.id, ciudad: info.nombre, pais: info.pais, dia: 1, estado: 'no_disponible' }] : [];
      }
      const filas = pronosticos(ciudad, consulta, ahora);
      const estado = filas[0]?.['estado'];
      if (estado === 'desactualizado') advertencias.push(`El pronóstico de ${CATALOGO.get(id)?.nombre ?? id} supera su vigencia.`);
      if (estado === 'no_disponible') advertencias.push(`El pronóstico de ${CATALOGO.get(id)?.nombre ?? id} es demasiado antiguo y no se muestra.`);
      if (filas.length < (consulta.dias ?? 1) && estado !== 'no_disponible') advertencias.push(`Solo hay ${filas.length} ventana(s) de 24 h disponibles para ${CATALOGO.get(id)?.nombre ?? id}.`);
      return filas;
    });
    // Sin `campos` la respuesta omite los 24 puntos horarios; con `campos=horas` los incluye.
    const resultado = consulta.campos ? datos : datos.map(({ horas: _horas, ...resto }) => resto);
    return {
      datos: resultado,
      metadatos: {
        fuentes: instantanea.fuentes,
        fechaActualizacion: instantanea.fechaActualizacion,
        fechaCaducidad: instantanea.fechaCaducidad,
        desactualizado: frescura.desactualizado || datos.some((d) => d['estado'] !== 'fresco'),
        versionDatos: instantanea.versionDatos,
        ...(advertencias.length > 0 && { advertencias: [...new Set(advertencias)] }),
      },
    };
  },
};
