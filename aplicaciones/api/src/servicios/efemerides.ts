import { esquemaConsultaEfemerides, esquemaInstantaneaEfemerides, esquemaMesEfemerides, type InstantaneaEfemerides } from '@maninhood/contratos';
import type { z } from 'zod';
import { evaluarFrescura } from '../almacenamiento/frescura.js';
import { claveInstantanea } from '../almacenamiento/instantaneas-kv.js';
import type { DefinicionServicio, ErrorServicio } from './tipos.js';

type ConsultaEfemerides = z.output<typeof esquemaConsultaEfemerides>;

const SIN_DATOS: ErrorServicio = { estado: 503, codigo: 'DATOS_NO_DISPONIBLES', mensaje: 'No hay datos disponibles para esta consulta.' };

function analizarDia(bruta: unknown, segmento: string): InstantaneaEfemerides | null {
  if (bruta === null || bruta === undefined) return null;
  const analizada = esquemaInstantaneaEfemerides.safeParse(bruta);
  if (analizada.success) return analizada.data;
  console.error('Instantánea de efemérides no válida', { segmento });
  return null;
}

/** Saca un día del calendario mensual; solo se valida ese día, no el mes entero (CPU del plan Free). */
function extraerDia(bruta: unknown, dia: string, segmento: string): InstantaneaEfemerides | null {
  if (bruta === null || bruta === undefined) return null;
  const mes = esquemaMesEfemerides.safeParse(bruta);
  if (!mes.success) {
    console.error('Instantánea de efemérides no válida', { segmento });
    return null;
  }
  const { dias, ...comun } = mes.data;
  return dias[dia] === undefined ? null : analizarDia({ ...comun, datos: dias[dia] }, segmento);
}

export const servicioEfemerides: DefinicionServicio<ConsultaEfemerides> = {
  contrato: 'efemerides',
  camposMinimos: ['anio'],
  esquemaConsulta: esquemaConsultaEfemerides,
  validar({ dia, mes }) {
    // Año bisiesto de referencia: el 29 de febrero es un día válido del calendario.
    const fecha = new Date(Date.UTC(2024, mes - 1, dia));
    return fecha.getUTCMonth() === mes - 1 ? null : { estado: 422, codigo: 'FECHA_NO_ADMITIDA', mensaje: 'Ese día no existe en el mes indicado.' };
  },
  async resolver(consulta, { instantaneas, reloj }, servicio) {
    const dia = String(consulta.dia).padStart(2, '0');
    const mes = String(consulta.mes).padStart(2, '0');
    const tipo = consulta.tipo ?? 'destacadas';
    const ahora = reloj.ahora();
    // La recopilación diaria solo trae destacadas: el resto de listas sale directamente del calendario anual.
    const diaria = tipo === 'destacadas' ? analizarDia(await instantaneas.leer(claveInstantanea(servicio, `${mes}-${dia}`)), `${mes}-${dia}`) : null;
    const frescuraDiaria = diaria && evaluarFrescura(diaria, ahora);
    const vigente = frescuraDiaria?.servible && !frescuraDiaria.desactualizado;
    const instantanea = (vigente ? diaria : extraerDia(await instantaneas.leer(claveInstantanea(servicio, `mes-${mes}`)), dia, `mes-${mes}`)) ?? diaria;
    if (!instantanea) return SIN_DATOS;
    const frescura = evaluarFrescura(instantanea, ahora);
    if (!frescura.servible) return SIN_DATOS;

    const filtradas = instantanea.datos.filter((e) => e.tipo === tipo && (!consulta.categoria || e.categoria === consulta.categoria));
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
