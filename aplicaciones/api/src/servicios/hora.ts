import { esquemaConsultaHora, type HoraZona } from '@maninhood/contratos';
import type { z } from 'zod';
import type { DefinicionServicio } from './tipos.js';

type ConsultaHora = z.output<typeof esquemaConsultaHora>;

const FUENTE_IANA = {
  nombre: 'ManinHood (cálculo local)',
  enlace: 'https://www.iana.org/time-zones',
  atribucion: 'Base de datos de zonas horarias IANA incluida en el entorno de ejecución',
};

function zonaValida(zona: string): boolean {
  try {
    new Intl.DateTimeFormat('es', { timeZone: zona });
    return true;
  } catch {
    return false;
  }
}

/** Descompone un instante en la zona dada usando solo Intl (sin dependencias). */
export function horaEnZona(instante: Date, zona: string): HoraZona {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('es', {
      timeZone: zona,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
      weekday: 'long',
      timeZoneName: 'longOffset',
    })
      .formatToParts(instante)
      .map((p) => [p.type, p.value]),
  );
  // longOffset devuelve «GMT-05:00», o solo «GMT» cuando el desplazamiento es cero.
  const desplazamiento = partes['timeZoneName']?.replace('GMT', '') || '+00:00';
  const fecha = `${partes['year']}-${partes['month']}-${partes['day']}`;
  const hora = `${partes['hour']}:${partes['minute']}:${partes['second']}`;
  return {
    zona,
    fechaHora: `${fecha}T${hora}${desplazamiento}`,
    fecha,
    hora,
    desplazamientoUtc: desplazamiento,
    diaSemana: partes['weekday'] as HoraZona['diaSemana'],
  };
}

export const servicioHora: DefinicionServicio<ConsultaHora> = {
  slug: 'hora',
  unidades: 1,
  camposMinimos: ['zona'],
  esquemaConsulta: esquemaConsultaHora,
  validar(consulta) {
    const invalida = (consulta.zonas ?? []).find((zona) => !zonaValida(zona));
    return invalida ? { estado: 422, codigo: 'ZONA_NO_ADMITIDA', mensaje: `La zona horaria «${invalida}» no existe.` } : null;
  },
  async resolver(consulta, { reloj }) {
    const ahora = reloj.ahora();
    ahora.setUTCMilliseconds(0);
    return {
      datos: (consulta.zonas ?? ['UTC']).map((zona) => ({ ...horaEnZona(ahora, zona) })),
      metadatos: {
        fuentes: [FUENTE_IANA],
        fechaActualizacion: ahora.toISOString(),
        fechaCaducidad: new Date(ahora.getTime() + 1000).toISOString(),
        desactualizado: false,
        versionDatos: 'calculo-local',
      },
    };
  },
};
