import { esquemaConsultaEfemerides, esquemaInstantaneaEfemerides } from '@maninhood/contratos';
import type { z } from 'zod';
import { evaluarFrescura } from '../almacenamiento/frescura.js';
import { claveInstantanea } from '../almacenamiento/instantaneas-kv.js';
import type { DefinicionServicio, ErrorServicio } from './tipos.js';

type ConsultaEfemerides = z.output<typeof esquemaConsultaEfemerides>;

const SIN_DATOS: ErrorServicio = { estado: 503, codigo: 'DATOS_NO_DISPONIBLES', mensaje: 'No hay datos disponibles para esta consulta.' };

export const servicioEfemerides: DefinicionServicio<ConsultaEfemerides> = {
  slug: 'efemerides',
  unidades: 1,
  camposMinimos: ['anio'],
  esquemaConsulta: esquemaConsultaEfemerides,
  validar({ dia, mes }) {
    // Año bisiesto de referencia: el 29 de febrero es un día válido del calendario.
    const fecha = new Date(Date.UTC(2024, mes - 1, dia));
    return fecha.getUTCMonth() === mes - 1 ? null : { estado: 422, codigo: 'FECHA_NO_ADMITIDA', mensaje: 'Ese día no existe en el mes indicado.' };
  },
  async resolver(consulta, { instantaneas, reloj }) {
    const segmento = `${String(consulta.mes).padStart(2, '0')}-${String(consulta.dia).padStart(2, '0')}`;
    const bruta = await instantaneas.leer(claveInstantanea('efemerides', segmento));
    if (bruta === null) return SIN_DATOS;
    const analizada = esquemaInstantaneaEfemerides.safeParse(bruta);
    if (!analizada.success) {
      console.error('Instantánea de efemérides no válida', { segmento });
      return SIN_DATOS;
    }
    const instantanea = analizada.data;
    const frescura = evaluarFrescura(instantanea, reloj.ahora());
    if (!frescura.servible) return SIN_DATOS;

    const filtradas = consulta.categoria ? instantanea.datos.filter((e) => e.categoria === consulta.categoria) : instantanea.datos;
    const cantidad = consulta.cantidad ?? 10;
    const pagina = consulta.pagina ?? 1;
    const datos = filtradas.slice((pagina - 1) * cantidad, pagina * cantidad);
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
