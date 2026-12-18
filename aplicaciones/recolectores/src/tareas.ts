import { esquemaInstantaneaDivisas } from '@maninhood/contratos';
import { adaptadorDivisasSimulado } from './adaptadores/divisas-simulado.js';
import { esquemaConfiguracion, type Tarea } from './tipos.js';

/**
 * Tareas de recopilación. Añadir una fuente real exige: ficha de licencia
 * aprobada, hosts en la lista de su adaptador y licencia «aprobada» aquí.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- cada tarea tiene su propio tipo de datos
export const tareas: Tarea<any>[] = [
  {
    servicio: 'divisas',
    segmento: 'internacional',
    licencia: 'fixture',
    fuentes: [
      {
        nombre: 'Fixture de ManinHood API Hub',
        enlace: 'https://github.com/yoenispantoja/maninhood-api-hub',
        atribucion: 'Tasas sintéticas para pruebas; no son cotizaciones reales',
      },
    ],
    // El BCE publica una vez por día hábil: se consulta cada 4 h y se tolera un
    // fin de semana largo antes de dejar de servir.
    configuracion: esquemaConfiguracion.parse({
      habilitado: true,
      actualizacionMinutos: 240,
      timeoutSegundos: 10,
      maximoReintentos: 2,
      vigenciaSegundos: 36 * 3600,
      antiguedadMaximaSegundos: 5 * 86_400,
      maximoBytes: 32_768,
    }),
    adaptador: adaptadorDivisasSimulado,
    esquemaInstantanea: esquemaInstantaneaDivisas,
    fechaDatos: (datos: { fecha: string }) => `${datos.fecha}T16:00:00Z`,
  },
];
