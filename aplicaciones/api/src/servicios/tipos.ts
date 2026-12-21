import type { z } from 'zod';
import type { CodigoError, Metadatos } from '@maninhood/contratos';
import type { Dependencias } from '../dependencias.js';

export interface ErrorServicio {
  estado: 400 | 422 | 503;
  codigo: CodigoError;
  mensaje: string;
}

export interface ResultadoDatos {
  datos: Record<string, unknown>[];
  metadatos: Omit<Metadatos, 'servicio' | 'version'>;
}

/**
 * Implementación en código de un contrato de /v1. La ficha (D1) decide si el
 * servicio está publicado, sus filtros y sus unidades; esto solo sabe validar y
 * resolver. validar() corre ANTES de reservar cuota (rechazos baratos);
 * resolver() solo tras reservarla, y nunca llama a proveedores externos: lee
 * instantáneas o calcula en local.
 */
export interface DefinicionServicio<C extends { campos?: readonly string[] | undefined }> {
  contrato: string;
  camposMinimos: readonly string[];
  esquemaConsulta: z.ZodType<C>;
  /** `ahora` permite validar ventanas de fechas respecto a hoy con el reloj de la petición. */
  validar?(consulta: C, ahora: Date): ErrorServicio | null;
  resolver(consulta: C, deps: Dependencias, servicio: string): Promise<ResultadoDatos | ErrorServicio>;
  /** Solo en subrecursos (/v1/{servicio}/{recurso}): parámetros que admite, ya que no dependen de la ficha. */
  filtros?: readonly string[];
  /** Rutas colgadas del servicio (p. ej. /v1/hora/zonas); comparten ficha, ciclo de vida y cuota. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- cada subrecurso tiene su propio tipo de consulta
  subrecursos?: Readonly<Record<string, DefinicionServicio<any>>>;
}

export function esError(valor: ResultadoDatos | ErrorServicio): valor is ErrorServicio {
  return 'codigo' in valor;
}
