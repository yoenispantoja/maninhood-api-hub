import { z } from 'zod';
import { esquemaRespuestaExito } from './comunes.ts';
import { esquemaRespuestaError, type CodigoError } from './errores.ts';
import { esquemaRespuestaEstado } from './estado.ts';
import { esquemaConsultaEfemerides, esquemaDatosEfemerides } from './servicios/efemerides.ts';
import { esquemaConsultaHora, esquemaDatosHora } from './servicios/hora.ts';
import { esquemaConsultaDivisas, esquemaDatosDivisas, monedasInternacionales } from './servicios/divisas.ts';

/**
 * Genera el documento OpenAPI 3.1 a partir de los esquemas Zod: única fuente de
 * verdad. `npm run documentacion:generar` lo escribe en documentacion/ y una
 * prueba falla si el archivo versionado diverge de lo generado.
 */

type Esquema = Record<string, unknown>;

const aJson = (esquema: z.ZodType, io: 'input' | 'output'): Esquema =>
  z.toJSONSchema(esquema, { io, unrepresentable: 'any', target: 'draft-2020-12' }) as Esquema;

function sinMeta({ $schema, ...resto }: Esquema): Esquema {
  return resto;
}

function parametrosConsulta(consulta: z.ZodObject): unknown[] {
  return Object.entries(consulta.shape).map(([nombre, campo]) => {
    const { description, ...schema } = sinMeta(aJson(campo as z.ZodType, 'input'));
    return {
      name: nombre,
      in: 'query',
      required: !(campo as z.ZodType).safeParse(undefined).success,
      description,
      schema,
    };
  });
}

const respuestaError = (descripcion: string, codigos: CodigoError[]) => ({
  description: `${descripcion} Códigos: ${codigos.join(', ')}.`,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/RespuestaError' } } },
});

const cabecerasCuota = {
  'X-Cuota-Limite': { description: 'Unidades diarias de la aplicación.', schema: { type: 'integer' } },
  'X-Cuota-Restante': { description: 'Unidades restantes hoy (UTC).', schema: { type: 'integer' } },
  'X-Cuota-Reinicio': { description: 'Momento del reinicio (segundos Unix, UTC).', schema: { type: 'integer' } },
  'X-Id-Peticion': { description: 'Identificador para soporte.', schema: { type: 'string' } },
  ETag: { description: 'Versión de la respuesta para peticiones condicionales.', schema: { type: 'string' } },
};

function operacionDatos(opciones: {
  id: string;
  resumen: string;
  descripcion: string;
  etiqueta: string;
  consulta: z.ZodObject;
  datos: z.ZodType;
  errores422: CodigoError[];
  /** Estado mostrado en el catálogo del portal: no anunciar datos de prueba como reales. */
  estado: 'disponible' | 'datos-de-prueba';
}) {
  return {
    get: {
      operationId: opciones.id,
      'x-estado': opciones.estado,
      summary: opciones.resumen,
      description: opciones.descripcion,
      tags: [opciones.etiqueta],
      security: [{ claveApi: [] }],
      parameters: parametrosConsulta(opciones.consulta),
      responses: {
        '200': {
          description: 'Datos y metadatos de fuente y frescura.',
          headers: cabecerasCuota,
          content: { 'application/json': { schema: sinMeta(aJson(esquemaRespuestaExito(opciones.datos), 'output')) } },
        },
        '304': { description: 'Sin cambios respecto al ETag enviado. Consume cuota.', headers: cabecerasCuota },
        '400': respuestaError('Parámetro desconocido, repetido o con formato no válido.', ['PARAMETRO_NO_VALIDO', 'CONSULTA_EXCESIVA']),
        '401': respuestaError('Clave ausente, inválida, revocada o caducada.', ['CLAVE_NO_VALIDA']),
        '403': respuestaError('La clave no tiene permiso para este servicio u origen.', ['SERVICIO_NO_AUTORIZADO', 'ORIGEN_NO_AUTORIZADO']),
        '422': respuestaError('Valor bien formado pero no admitido.', opciones.errores422),
        '429': respuestaError('Límite alcanzado; ver Retry-After.', ['LIMITE_TEMPORAL', 'CUOTA_AGOTADA', 'LIMITE_GLOBAL']),
        '503': respuestaError('Datos o control no disponibles. Nunca se sirven datos sin control de cuota.', [
          'DATOS_NO_DISPONIBLES',
          'SERVICIO_SUSPENDIDO',
          'CONTROL_NO_DISPONIBLE',
        ]),
      },
    },
  };
}

/** Versión del contrato publicada en info.version; subirla al cambiar rutas o esquemas. */
export const VERSION_CONTRATO = '0.1.0';

export function generarOpenApi() {
  return {
    openapi: '3.1.1',
    info: {
      title: 'ManinHood API Hub',
      version: VERSION_CONTRATO,
      description:
        'API REST de información popular en español. Todas las rutas /v1 requieren la cabecera X-API-Key. ' +
        'Los datos se sirven desde instantáneas propias o cálculo local: ninguna petición consulta proveedores externos.',
    },
    servers: [{ url: 'http://127.0.0.1:8787', description: 'Desarrollo local (wrangler dev). Aún no hay entorno público.' }],
    tags: [
      { name: 'Utilidades', description: 'Servicios calculados localmente.' },
      { name: 'Calendario', description: 'Datos de calendario precargados.' },
      { name: 'Economía', description: 'Tipos de cambio de referencia (informativos).' },
      { name: 'Plataforma', description: 'Estado de la API.' },
    ],
    paths: {
      '/estado': {
        get: {
          operationId: 'obtenerEstado',
          summary: 'Estado de la API',
          description: 'Comprobación de vida. No requiere clave ni devuelve datos de servicios.',
          tags: ['Plataforma'],
          security: [],
          responses: {
            '200': {
              description: 'La API responde.',
              content: { 'application/json': { schema: sinMeta(aJson(esquemaRespuestaEstado, 'output')) } },
            },
          },
        },
      },
      '/v1/hora': operacionDatos({
        id: 'obtenerHora',
        resumen: 'Hora actual por zona horaria',
        descripcion: 'Calcula la hora de hasta 4 zonas IANA. Fuente: base de datos de zonas IANA del entorno de ejecución.',
        etiqueta: 'Utilidades',
        consulta: esquemaConsultaHora,
        datos: esquemaDatosHora,
        errores422: ['ZONA_NO_ADMITIDA'],
        estado: 'disponible',
      }),
      '/v1/efemerides': operacionDatos({
        id: 'obtenerEfemerides',
        resumen: 'Efemérides de un día',
        descripcion:
          'Acontecimientos de un día del año desde el catálogo precargado. Mientras el catálogo no esté revisado ' +
          'solo existen fixtures de prueba, marcados con una advertencia en metadatos.',
        etiqueta: 'Calendario',
        consulta: esquemaConsultaEfemerides,
        datos: esquemaDatosEfemerides,
        errores422: ['FECHA_NO_ADMITIDA'],
        estado: 'datos-de-prueba',
      }),
      '/v1/divisas': operacionDatos({
        id: 'obtenerDivisas',
        resumen: 'Tipos de cambio de referencia',
        descripcion:
          'Tasas informativas del mercado internacional calculadas desde la instantánea diaria (referencia EUR). ' +
          `Monedas admitidas: ${monedasInternacionales.join(', ')}. No es una cotización operativa. ` +
          'Hasta aprobar la fuente solo hay datos de prueba (fixture).',
        etiqueta: 'Economía',
        consulta: esquemaConsultaDivisas,
        datos: esquemaDatosDivisas,
        errores422: ['MONEDA_NO_ADMITIDA'],
        estado: 'datos-de-prueba',
      }),
    },
    components: {
      securitySchemes: {
        claveApi: { type: 'apiKey', in: 'header', name: 'X-API-Key', description: 'Clave privada (mhhub_live_) o pública (mhhub_pub_).' },
      },
      schemas: { RespuestaError: sinMeta(aJson(esquemaRespuestaError, 'output')) },
    },
  };
}
