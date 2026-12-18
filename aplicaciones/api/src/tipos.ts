import type { Dependencias } from './dependencias.js';

/** Tipado del contexto Hono: bindings del Worker y variables por petición. */
export interface Entorno {
  Bindings: Env & { SECRETO_CLAVES?: string };
  Variables: { idPeticion: string; deps: Dependencias };
}

export type FabricaDependencias = (env: Entorno['Bindings']) => Dependencias;
