import { z } from 'zod';
import { enteroTexto, esquemaInstantanea, listaCsv } from '../comunes.ts';

/**
 * /v1/tiempo: pronóstico por ciudad del catálogo cerrado (no hay coordenadas
 * libres: cada ciudad nueva es una decisión de catálogo). Se sirve desde una
 * instantánea que reescribe el recolector; ninguna petición llama al proveedor.
 */

export const ciudadesTiempo = [
  { id: 'la-habana-cu', nombre: 'La Habana', pais: 'Cuba', latitud: 23.1136, longitud: -82.3666, zona: 'America/Havana' },
  { id: 'madrid-es', nombre: 'Madrid', pais: 'España', latitud: 40.4168, longitud: -3.7038, zona: 'Europe/Madrid' },
  { id: 'miami-us', nombre: 'Miami', pais: 'Estados Unidos', latitud: 25.7617, longitud: -80.1918, zona: 'America/New_York' },
  { id: 'montevideo-uy', nombre: 'Montevideo', pais: 'Uruguay', latitud: -34.9011, longitud: -56.1645, zona: 'America/Montevideo' },
] as const;
export const idsCiudadesTiempo = ['la-habana-cu', 'madrid-es', 'miami-us', 'montevideo-uy'] as const;
export type IdCiudadTiempo = (typeof idsCiudadesTiempo)[number];

export const unidadesTiempo = ['metricas', 'imperiales'] as const;
export const estadosTiempo = ['fresco', 'desactualizado', 'no_disponible'] as const;
export const camposTiempo = ['ciudadId', 'ciudad', 'pais', 'dia', 'desde', 'hasta', 'minima', 'maxima', 'lluvia', 'simbolo', 'descripcion', 'unidades', 'estado', 'actualizadoEn', 'horas'] as const;

/** Frescura del pronóstico de una ciudad, medida desde la hora de actualización del modelo. */
export const VIGENCIA_TIEMPO_HORAS = 6;
export const ANTIGUEDAD_MAXIMA_TIEMPO_HORAS = 24;
export const HORAS_POR_DIA_TIEMPO = 24;

export const esquemaConsultaTiempo = z.strictObject({
  // Forma validada aquí; la pertenencia al catálogo da 422 CIUDAD_NO_ADMITIDA en el servicio.
  ciudadId: z
    .string()
    .regex(/^[a-z0-9-]{2,30}$/)
    .optional()
    .meta({ description: `Ciudad del catálogo (${idsCiudadesTiempo.join(', ')}). Sin ella se devuelven todas.`, example: 'la-habana-cu' }),
  dias: enteroTexto(1, 2).optional().meta({ description: 'Ventanas de 24 horas a devolver (1 o 2). Por defecto 1.', example: '1' }),
  unidades: z.enum(unidadesTiempo).optional().meta({ description: 'metricas (°C y mm, por defecto) o imperiales (°F y pulgadas).', example: 'metricas' }),
  campos: listaCsv(camposTiempo, camposTiempo.length)
    .optional()
    .meta({ description: `Campos a devolver: ${camposTiempo.join(', ')}. Siempre se incluyen ciudadId y dia. Los 24 puntos horarios (horas) solo salen si los pides.` }),
});

const simbolo = z.string().regex(/^[a-z_]{2,40}$/);

/** Un punto horario del pronóstico (temperatura en °C y lluvia en mm, siempre en la instantánea). */
export const esquemaPuntoHorario = z.object({
  temperatura: z.number().min(-80).max(65),
  lluviaMm: z.number().min(0).max(1000),
  simbolo,
});

/** Una ventana de 24 horas consecutivas, agregada en el recolector. */
export const esquemaDiaTiempo = z
  .object({
    desde: z.iso.datetime({ offset: true }),
    hasta: z.iso.datetime({ offset: true }),
    minima: z.int().min(-80).max(65),
    maxima: z.int().min(-80).max(65),
    lluviaMm: z.number().min(0).max(24_000),
    /** Símbolo dominante (sin sufijo _day/_night), útil para iconos del consumidor. */
    simbolo,
    descripcion: z.string().min(1).max(60),
    horas: z.array(esquemaPuntoHorario).length(HORAS_POR_DIA_TIEMPO),
  })
  .refine((d) => d.minima <= d.maxima, { message: 'La mínima no puede superar la máxima.' });
export type DiaTiempo = z.infer<typeof esquemaDiaTiempo>;

export const esquemaCiudadTiempo = z.object({
  ciudadId: z.enum(idsCiudadesTiempo),
  /** Hora de actualización del modelo según el proveedor. Define la frescura. */
  actualizadoEn: z.iso.datetime({ offset: true }),
  dias: z.array(esquemaDiaTiempo).min(1).max(2),
});
export type CiudadTiempo = z.infer<typeof esquemaCiudadTiempo>;

export const esquemaInstantaneaTiempo = esquemaInstantanea('tiempo', z.object({ ciudades: z.array(esquemaCiudadTiempo).min(1).max(idsCiudadesTiempo.length) }));
export type InstantaneaTiempo = z.infer<typeof esquemaInstantaneaTiempo>;

/** Elemento público: una ciudad en una ventana. Una ciudad sin datos válidos sale solo con su estado. */
export const esquemaPronosticoTiempo = z.object({
  ciudadId: z.enum(idsCiudadesTiempo),
  ciudad: z.string(),
  pais: z.string(),
  dia: z.int().min(1).max(2),
  desde: z.iso.datetime({ offset: true }),
  hasta: z.iso.datetime({ offset: true }),
  minima: z.int(),
  maxima: z.int(),
  lluvia: z.number().min(0),
  simbolo: simbolo,
  descripcion: z.string(),
  unidades: z.enum(unidadesTiempo),
  estado: z.enum(estadosTiempo),
  actualizadoEn: z.iso.datetime({ offset: true }),
  horas: z.array(z.object({ hora: z.iso.datetime({ offset: true }), temperatura: z.number(), lluvia: z.number().min(0), simbolo })).length(HORAS_POR_DIA_TIEMPO),
});
export const esquemaDatosTiempo = z.array(esquemaPronosticoTiempo.partial().required({ ciudadId: true, dia: true }));
