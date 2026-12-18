import { z } from 'zod';
import type { Fuente } from '@maninhood/contratos';

/** Configuración por servicio (05-DATOS-Y-CACHE, «Frescura y recuperación»). */
export const esquemaConfiguracion = z.object({
  habilitado: z.boolean(),
  actualizacionMinutos: z.int().min(15).max(10_080),
  timeoutSegundos: z.int().min(1).max(15),
  maximoReintentos: z.int().min(0).max(2),
  vigenciaSegundos: z.int().positive(),
  antiguedadMaximaSegundos: z.int().positive(),
  maximoBytes: z.int().positive().max(131_072),
});
export type Configuracion = z.infer<typeof esquemaConfiguracion>;

/** Lo que un adaptador puede usar: nada de parámetros de consumidores ni URLs libres. */
export interface ContextoRecopilacion {
  ahora: Date;
  timeoutMs: number;
  maximoBytes: number;
  /** Cuenta como llamada externa en el presupuesto diario. */
  registrarLlamada(): void;
}

export interface AdaptadorProveedor<T> {
  identificador: string;
  obtener(contexto: ContextoRecopilacion): Promise<unknown>;
  /** Puro: convierte la respuesta del proveedor (no confiable) al formato interno. */
  normalizar(origen: unknown): T;
}

/**
 * Estado de licencia de la fuente: «pendiente» nunca publica (T29); «fixture»
 * solo publica en MODO local y marca la instantánea como datos de prueba.
 */
export type EstadoLicencia = 'aprobada' | 'pendiente' | 'fixture';

export interface Tarea<T> {
  servicio: string;
  segmento: string;
  licencia: EstadoLicencia;
  fuentes: Fuente[];
  configuracion: Configuracion;
  adaptador: AdaptadorProveedor<T>;
  /** Esquema completo de la instantánea del contrato (se valida antes de publicar). */
  esquemaInstantanea: z.ZodType;
  /** Fecha de publicación/observación real de los datos, no la de recopilación. */
  fechaDatos(datos: T): string;
}
