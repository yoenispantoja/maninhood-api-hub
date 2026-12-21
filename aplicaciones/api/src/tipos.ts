import type { Dependencias } from './dependencias.js';

/** Tipado del contexto Hono: bindings del Worker y variables por petición. */
export interface Entorno {
  Bindings: Env & { SECRETO_CLAVES?: string; SECRETO_ADMIN?: string; SECRETO_INTERNO?: string; SECRETO_INGESTA_ZONADESTRIKE?: string; RECOLECTORES?: Fetcher };
  Variables: { idPeticion: string; deps: Dependencias; actor: string };
}

export type FabricaDependencias = (env: Entorno['Bindings']) => Dependencias;
