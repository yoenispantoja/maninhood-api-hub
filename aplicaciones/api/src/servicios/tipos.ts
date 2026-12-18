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
 * Contrato interno de un servicio de /v1. validar() corre ANTES de reservar
 * cuota (rechazos baratos); resolver() solo tras reservarla, y nunca llama a
 * proveedores externos: lee instantáneas o calcula en local.
 */
export interface DefinicionServicio<C extends { campos?: readonly string[] | undefined }> {
  slug: string;
  unidades: number;
  camposMinimos: readonly string[];
  esquemaConsulta: z.ZodType<C>;
  validar?(consulta: C): ErrorServicio | null;
  resolver(consulta: C, deps: Dependencias): Promise<ResultadoDatos | ErrorServicio>;
}

export function esError(valor: ResultadoDatos | ErrorServicio): valor is ErrorServicio {
  return 'codigo' in valor;
}
