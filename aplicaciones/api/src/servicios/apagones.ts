import { esquemaConsultaApagones, esquemaInstantaneaApagones } from '@maninhood/contratos';
import type { z } from 'zod';
import { evaluarFrescura } from '../almacenamiento/frescura.js';
import { claveInstantanea } from '../almacenamiento/instantaneas-kv.js';
import type { DefinicionServicio, ErrorServicio } from './tipos.js';

type ConsultaApagones = z.output<typeof esquemaConsultaApagones>;

const SIN_DATOS: ErrorServicio = { estado: 503, codigo: 'DATOS_NO_DISPONIBLES', mensaje: 'No hay datos de apagones disponibles.' };

/**
 * /v1/apagones: una sola instantánea nacional. El crédito a CiberCuba y el enlace a
 * su página salen siempre en `metadatos.fuentes` (viene de la fuente registrada) y se
 * repiten en las advertencias para que ningún consumidor pueda ignorarlos.
 */
export const servicioApagones: DefinicionServicio<ConsultaApagones> = {
  contrato: 'apagones',
  camposMinimos: [],
  esquemaConsulta: esquemaConsultaApagones,
  validar({ fecha }) {
    if (!fecha) return null;
    const real = new Date(`${fecha}T00:00:00Z`);
    return Number.isNaN(real.getTime()) || real.toISOString().slice(0, 10) !== fecha ? { estado: 422, codigo: 'FECHA_NO_ADMITIDA', mensaje: 'La fecha no es un día válido (AAAA-MM-DD).' } : null;
  },
  async resolver(consulta, { instantaneas, reloj }, servicio) {
    const bruta = await instantaneas.leer(claveInstantanea(servicio, 'nacional'));
    if (bruta === null) return SIN_DATOS;
    const analizada = esquemaInstantaneaApagones.safeParse(bruta);
    if (!analizada.success) {
      console.error('Instantánea de apagones no válida');
      return SIN_DATOS;
    }
    const { datos: publicado, ...instantanea } = analizada.data;
    const frescura = evaluarFrescura(instantanea, reloj.ahora());
    if (!frescura.servible) return SIN_DATOS;

    const advertencias = [...frescura.advertencias];
    let { parte, incidencias } = publicado;
    if (consulta.fecha) {
      if (parte && parte.fecha !== consulta.fecha) {
        advertencias.push(`El parte disponible es del ${parte.fecha}, no del ${consulta.fecha}.`);
        parte = null;
      }
      incidencias = incidencias?.filter((i) => i.momento.slice(0, 10) === consulta.fecha) ?? null;
    }
    const fuente = instantanea.fuentes[0];
    if (fuente) advertencias.push(`Datos de ${fuente.atribucion || fuente.nombre}: ${fuente.enlace}`);
    return {
      datos: [{ parte, red: publicado.red, centrales: publicado.centrales, incidencias }],
      metadatos: {
        fuentes: instantanea.fuentes,
        fechaActualizacion: instantanea.fechaActualizacion,
        fechaCaducidad: instantanea.fechaCaducidad,
        desactualizado: frescura.desactualizado,
        versionDatos: instantanea.versionDatos,
        advertencias,
      },
    };
  },
};
