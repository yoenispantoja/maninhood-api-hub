import type { z } from 'zod';
import type { FuenteServicio } from '@maninhood/contratos';

/**
 * Colectores de servicios: un adaptador pequeño por servicio sobre un ejecutor
 * común (robots.txt, lectura condicional, reintentos, presupuesto, último valor
 * bueno, publicación solo si cambió). El adaptador solo decide QUÉ leer y cómo
 * convertirlo; todo lo demás es del ejecutor.
 */

export type ModoColector = 'ciclo' | 'manual' | 'prueba';

/** Estado de lectura condicional por clave de lectura (p. ej. una ciudad). */
export interface EstadoLectura {
  etag?: string;
  ultimaModificacion?: string;
  /** Hasta cuándo no se vuelve a pedir (cabecera Expires, con un mínimo). */
  expira?: string;
}

export interface FuenteColector extends FuenteServicio {
  lecturas: Record<string, EstadoLectura>;
}

export interface OpcionesLecturaColector {
  /** Identifica la lectura para su estado condicional (p. ej. «la-habana-cu»). */
  clave: string;
  tipos: readonly string[];
  maximoBytes: number;
  cabeceras?: Record<string, string>;
  /** Por defecto true: ETag/If-Modified-Since y respeto de Expires (no en pruebas). */
  condicional?: boolean;
  /** Respeta Expires pero no envía ETag/If-Modified-Since: cuando toca leer, siempre llega el cuerpo completo. */
  sinValidadores?: boolean;
  /** Mínimo entre lecturas de esta clave aunque el proveedor no dé Expires. */
  minimoMinutos?: number;
}

export type LecturaColector =
  | { estado: 'nueva'; texto: string; url: string }
  | { estado: 'sin_cambios'; motivo: 'no_modificado' | 'vigente' };

export interface ContextoColector {
  ahora: Date;
  modo: ModoColector;
  /** MODO del Worker (local, staging, produccion). */
  entorno: string;
  /** Fuentes que el colector puede usar: las aprobadas, o solo la probada. */
  fuentes: readonly FuenteColector[];
  fuente(id: string): FuenteColector | undefined;
  leer(fuente: FuenteColector, destino: URL, opciones: OpcionesLecturaColector): Promise<LecturaColector>;
  /** Instantánea publicada actualmente (último valor bueno), sin validar. */
  anterior(segmento: string): Promise<unknown>;
  avisar(texto: string): void;
  /** Deja una incidencia visible en la administración sin abortar lo ya recopilado (p. ej. una fuente de dos falló). */
  incidencia(texto: string): void;
  /** Olvida el estado condicional de una lectura cuyo contenido se rechazó (la siguiente será completa). */
  descartarLectura(fuente: FuenteColector, clave: string): void;
}

export interface SalidaInstantanea {
  segmento: string;
  datos: unknown;
  /** Fecha real de los datos (no la de recopilación); de ella cuelgan caducidad y límite. */
  fechaActualizacion: string;
  /** Fuentes que respaldan estos datos (sus créditos salen en los metadatos). */
  fuentesUsadas: readonly string[];
}

export interface Colector {
  servicio: string;
  /** Cada cuántos minutos se intenta (presupuesto Free: ver ESTADO.md). */
  actualizacionMinutos: number;
  vigenciaSegundos: number;
  antiguedadMaximaSegundos: number;
  /** Copia de la versión anterior al publicar (false para datos que cambian cada pocas horas). */
  respaldo: boolean;
  /** Esquema completo de la instantánea del contrato. */
  esquemaInstantanea: z.ZodType;
  recopilar(contexto: ContextoColector): Promise<SalidaInstantanea[]>;
}

/** Error de datos: la fuente respondió pero lo recibido no pasa las comprobaciones. */
export class ErrorDatos extends Error {
  override name = 'ErrorDatos';
}
