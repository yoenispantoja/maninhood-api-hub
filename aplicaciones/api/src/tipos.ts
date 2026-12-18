/** Tipado del contexto Hono: bindings del Worker y variables por petición. */
export interface Entorno {
  Bindings: Env;
  Variables: { idPeticion: string };
}
