import { clasificarDeporte, esquemaConsultaNoticiasDeportes, esquemaInstantaneaNoticias, frescuraNoticia } from '@maninhood/contratos';
import type { z } from 'zod';
import { evaluarFrescura } from '../almacenamiento/frescura.js';
import { claveInstantanea } from '../almacenamiento/instantaneas-kv.js';
import { coincide, plano } from './noticias.js';
import type { DefinicionServicio, ErrorServicio } from './tipos.js';

type ConsultaNoticiasDeportes = z.output<typeof esquemaConsultaNoticiasDeportes>;
const SIN_DATOS: ErrorServicio = { estado: 503, codigo: 'DATOS_NO_DISPONIBLES', mensaje: 'No hay una edición de noticias deportivas disponible.' };

/**
 * /v1/noticias-deportes: lee la categoría «deportes» de la edición de /v1/noticias (una lectura de KV, sin
 * recopilación ni escrituras propias) y añade el deporte con `clasificarDeporte` al servir. Mismas fuentes
 * aprobadas que Noticias: retirar una allí la retira aquí en la siguiente edición.
 */
export const servicioNoticiasDeportes: DefinicionServicio<ConsultaNoticiasDeportes> = {
  contrato: 'noticias-deportes',
  camposMinimos: ['id', 'enlace'],
  esquemaConsulta: esquemaConsultaNoticiasDeportes,
  async resolver(consulta, { instantaneas, reloj }) {
    const bruta = await instantaneas.leer(claveInstantanea('noticias', 'deportes'));
    if (bruta === null) return SIN_DATOS;
    const analizada = esquemaInstantaneaNoticias.safeParse(bruta);
    if (!analizada.success) {
      console.error('Edición de noticias deportivas no válida');
      return SIN_DATOS;
    }
    const instantanea = analizada.data;
    const ahora = reloj.ahora();
    const frescura = evaluarFrescura(instantanea, ahora);
    if (!frescura.servible) return SIN_DATOS;

    const q = consulta.q ? plano(consulta.q) : null;
    const filtradas = instantanea.datos
      .filter((n) => coincide(n, consulta, q))
      .map((n) => ({ ...n, deporte: clasificarDeporte(n) }))
      .filter((n) => !consulta.deporte || n.deporte === consulta.deporte);
    const cantidad = consulta.cantidad ?? 20;
    const pagina = consulta.pagina ?? 1;
    const datos = filtradas.slice((pagina - 1) * cantidad, pagina * cantidad).map((n) => ({ ...n, frescura: frescuraNoticia(n.fechaPublicacion, ahora) }));
    return {
      datos,
      metadatos: {
        fuentes: instantanea.fuentes,
        fechaActualizacion: instantanea.fechaActualizacion,
        fechaCaducidad: instantanea.fechaCaducidad,
        desactualizado: frescura.desactualizado,
        versionDatos: instantanea.versionDatos,
        ...(frescura.advertencias.length > 0 && { advertencias: frescura.advertencias }),
        paginacion: { pagina, cantidad: datos.length, hayMas: pagina * cantidad < filtradas.length },
      },
    };
  },
};
