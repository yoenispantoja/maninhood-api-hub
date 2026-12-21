import { z } from 'zod';
import { esquemaRespuestaExito } from './comunes.ts';
import { esquemaRespuestaError, type CodigoError } from './errores.ts';
import { esquemaRespuestaEstado } from './estado.ts';
import { contratosServicio, parametrosComunes } from './motor/contratos.ts';
import { dominiosServicio, entradaCatalogo, type EntradaCatalogo, type FichaServicio } from './motor/ficha.ts';
import { fichasIniciales } from './motor/fichas-iniciales.ts';

/**
 * Genera el documento OpenAPI 3.1 a partir de los esquemas Zod y de las fichas de
 * servicio: solo aparecen los servicios publicados. La API lo genera en tiempo de
 * ejecución con el manifiesto del catálogo; `npm run documentacion:generar`
 * escribe en documentacion/ la versión de una base de datos recién migrada y una
 * prueba falla si el archivo versionado diverge de lo generado.
 */

type Esquema = Record<string, unknown>;

const aJson = (esquema: z.ZodType, io: 'input' | 'output'): Esquema =>
  z.toJSONSchema(esquema, { io, unrepresentable: 'any', target: 'draft-2020-12' }) as Esquema;

function sinMeta({ $schema, ...resto }: Esquema): Esquema {
  return resto;
}

function parametrosConsulta(consulta: z.ZodObject, filtros: readonly string[]): unknown[] {
  const habilitados = new Set([...filtros, ...parametrosComunes]);
  return Object.entries(consulta.shape).filter(([nombre]) => habilitados.has(nombre)).map(([nombre, campo]) => {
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
  filtros: readonly string[];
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
      parameters: parametrosConsulta(opciones.consulta, opciones.filtros),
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
        ...(opciones.errores422.length > 0 && { '422': respuestaError('Valor bien formado pero no admitido.', opciones.errores422) }),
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
export const VERSION_CONTRATO = '0.7.0';

/** Nombre de operación estable a partir del id del servicio: cuenta-regresiva → obtenerCuentaRegresiva. */
const idOperacion = (id: string) => `obtener${id.replace(/(^|-)([a-z])/g, (_, _g, letra: string) => letra.toUpperCase())}`;

const descripcionesDominio: Record<(typeof dominiosServicio)[number], string> = {
  Utilidades: 'Servicios calculados localmente.',
  Calendario: 'Datos de calendario precargados.',
  Economía: 'Tipos de cambio de referencia (informativos).',
  Actualidad: 'Titulares recopilados de fuentes aprobadas, con enlace al original.',
  Clima: 'Pronósticos para un catálogo de ciudades.',
  Entretenimiento: 'Contenido de entretenimiento etiquetado como tal.',
  Cultura: 'Catálogos culturales revisados.',
};

/** Servicios del catálogo público con estado disponible o de prueba (no los «próximamente»). */
export type ServicioDocumentado = Pick<EntradaCatalogo, 'id' | 'contrato' | 'nombre' | 'descripcion' | 'dominio' | 'filtros' | 'estado'>;

/** Lo que documenta una base de datos recién migrada (fichas iniciales publicadas). */
export function serviciosDocumentadosIniciales(): ServicioDocumentado[] {
  const ahora = '2026-01-01T00:00:00.000Z';
  return fichasIniciales.flatMap((f) => {
    const entrada = entradaCatalogo({ ...f, actualizadoEn: ahora } satisfies FichaServicio);
    return entrada && entrada.estado !== 'proximamente' ? [entrada] : [];
  });
}

/**
 * `urlServidor` es la URL pública de la API que sirve el documento (su propio origen o la
 * configurada). Sin ella no se incluye `servers`: el documento versionado no puede
 * conocer el entorno y nunca debe anunciar una dirección de desarrollo.
 */
export function generarOpenApi(servicios: readonly ServicioDocumentado[] = serviciosDocumentadosIniciales(), urlServidor?: string) {
  const documentados = servicios.filter((s) => s.estado !== 'proximamente' && contratosServicio[s.contrato]);
  const paths: Record<string, unknown> = {};
  for (const s of [...documentados].sort((a, b) => a.id.localeCompare(b.id))) {
    const contrato = contratosServicio[s.contrato];
    if (!contrato) continue;
    paths[`/v1/${s.id}`] = operacionDatos({
      id: idOperacion(s.id),
      resumen: s.nombre,
      descripcion:
        s.descripcion + (s.estado === 'datos-de-prueba' ? ' Mientras la fuente no esté aprobada solo hay datos de prueba, marcados con una advertencia en metadatos.' : ''),
      etiqueta: s.dominio,
      consulta: contrato.consulta,
      filtros: s.filtros,
      datos: contrato.datos,
      errores422: contrato.errores422,
      estado: s.estado === 'datos-de-prueba' ? 'datos-de-prueba' : 'disponible',
    });
    for (const [recurso, sub] of Object.entries(contrato.subrecursos ?? {})) {
      paths[`/v1/${s.id}/${recurso}`] = operacionDatos({
        id: `${idOperacion(s.id)}${idOperacion(recurso).slice('obtener'.length)}`,
        resumen: sub.resumen,
        descripcion: `${sub.resumen} de «${s.nombre}». Comparte clave, cuota y ciclo de vida con /v1/${s.id}.`,
        etiqueta: s.dominio,
        consulta: sub.consulta,
        filtros: Object.keys(sub.consulta.shape),
        datos: sub.datos,
        errores422: sub.errores422,
        estado: s.estado === 'datos-de-prueba' ? 'datos-de-prueba' : 'disponible',
      });
    }
  }
  const dominiosUsados = new Set(documentados.map((s) => s.dominio));
  return {
    openapi: '3.1.1',
    info: {
      title: 'ManinHood API Hub',
      version: VERSION_CONTRATO,
      description:
        'API REST de información popular en español. Todas las rutas /v1 requieren la cabecera X-API-Key. ' +
        'Los datos se sirven desde instantáneas propias o cálculo local: ninguna petición consulta proveedores externos.',
    },
    ...(urlServidor ? { servers: [{ url: urlServidor, description: 'API de ManinHood API Hub.' }] } : {}),
    tags: [
      ...dominiosServicio.filter((d) => dominiosUsados.has(d)).map((d) => ({ name: d, description: descripcionesDominio[d] })),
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
      ...paths,
    },
    components: {
      securitySchemes: {
        claveApi: { type: 'apiKey', in: 'header', name: 'X-API-Key', description: 'Clave privada (mhhub_live_) o pública (mhhub_pub_).' },
      },
      schemas: { RespuestaError: sinMeta(aJson(esquemaRespuestaError, 'output')) },
    },
  };
}
