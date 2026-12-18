import type { RepositorioInstantaneas } from '../dependencias.js';

/** Las instantáneas viven en un KV privado: ninguna ruta pública lo expone por clave. */
export function instantaneasKv(kv: KVNamespace): RepositorioInstantaneas {
  return { leer: (clave) => kv.get(clave, 'json') };
}

export const claveInstantanea = (servicio: string, segmento: string) => `datos:1:${servicio}:${segmento}`;
