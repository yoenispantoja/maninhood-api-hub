import { z } from 'zod';

/**
 * Piezas comunes del contrato (04-CONTRATO-REST): metadatos, paginación y
 * parámetros compartidos. Las consultas llegan como texto; cada esquema valida
 * el texto y lo transforma al tipo final.
 */

export const esquemaFuente = z.object({
  nombre: z.string(),
  enlace: z.url({ protocol: /^https$/ }),
  atribucion: z.string(),
});
export type Fuente = z.infer<typeof esquemaFuente>;

export const esquemaPaginacion = z.object({
  pagina: z.int().min(1),
  cantidad: z.int().min(0),
  hayMas: z.boolean(),
});

/** Cobertura y frescura por competición/región, para servicios que reúnen varias (p. ej. marcadores). */
export const esquemaCobertura = z.object({
  id: z.string(),
  nombre: z.string(),
  estado: z.enum(['al_dia', 'desactualizada', 'sin_datos']),
  actualizadoEn: z.iso.datetime({ offset: true }).nullable(),
  fuente: z.string(),
});
export type Cobertura = z.infer<typeof esquemaCobertura>;

export const esquemaMetadatos = z.object({
  servicio: z.string(),
  version: z.literal('1'),
  fuentes: z.array(esquemaFuente).min(1),
  fechaActualizacion: z.iso.datetime({ offset: true }),
  fechaCaducidad: z.iso.datetime({ offset: true }),
  desactualizado: z.boolean(),
  versionDatos: z.string(),
  advertencias: z.array(z.string()).optional(),
  cobertura: z.array(esquemaCobertura).optional(),
  paginacion: esquemaPaginacion.optional(),
});
export type Metadatos = z.infer<typeof esquemaMetadatos>;

/** Sobre de éxito con el esquema de datos concreto de cada servicio. */
export function esquemaRespuestaExito<T extends z.ZodType>(datos: T) {
  return z.object({ exito: z.literal(true), datos, metadatos: esquemaMetadatos });
}

/** Entero en texto dentro de un rango; evita aceptar "1e3", "  5" o decimales. */
export function enteroTexto(minimo: number, maximo: number) {
  return z
    .string()
    .regex(/^\d{1,3}$/)
    .transform(Number)
    .pipe(z.int().min(minimo).max(maximo));
}

/**
 * Lista CSV de valores admitidos: sin duplicados y en orden determinista para
 * que consultas equivalentes produzcan la misma respuesta (y el mismo ETag).
 */
export function listaCsv<const T extends readonly [string, ...string[]]>(admitidos: T, maximo: number) {
  return z
    .string()
    .max(200)
    .transform((texto) => [...new Set(texto.split(',').map((v) => v.trim()))].sort())
    .pipe(z.array(z.enum(admitidos)).min(1).max(maximo));
}

export const parametroCantidad = enteroTexto(1, 50);
export const parametroPagina = enteroTexto(1, 10);

/**
 * Instantánea privada en KV (`datos:1:{servicio}:{segmento}`), autocontenida para
 * que la API la resuelva con una sola lectura. La escriben los recolectores tras
 * validarla; la API la vuelve a validar al leer. esFixture marca datos de prueba.
 */
export function esquemaInstantanea<S extends string, T extends z.ZodType>(servicio: S, datos: T) {
  return z.object({
    version: z.literal(1),
    servicio: z.literal(servicio),
    segmento: z.string().regex(/^[a-z0-9-]{1,40}$/),
    versionDatos: z.string().min(1).max(80),
    fechaActualizacion: z.iso.datetime({ offset: true }),
    fechaCaducidad: z.iso.datetime({ offset: true }),
    fechaLimite: z.iso.datetime({ offset: true }),
    esFixture: z.boolean(),
    fuentes: z.array(esquemaFuente).min(1),
    datos,
  });
}
