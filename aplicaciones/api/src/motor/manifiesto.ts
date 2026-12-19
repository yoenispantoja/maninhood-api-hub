import { CLAVE_MANIFIESTO, entradaCatalogo, type ManifiestoCatalogo } from '@maninhood/contratos';
import { listarFichas } from './fichas-d1.js';

/**
 * Regenera el manifiesto público del catálogo en KV a partir de las fichas.
 * /catalogo y /openapi.json solo leen este manifiesto: la ruta pública nunca
 * consulta D1 para describir el catálogo. Se llama tras cada cambio de ficha.
 */
export async function regenerarManifiesto(db: D1Database, kv: KVNamespace, ahora: Date): Promise<ManifiestoCatalogo> {
  const fichas = await listarFichas(db);
  const manifiesto: ManifiestoCatalogo = {
    version: 1,
    generadoEn: ahora.toISOString(),
    servicios: fichas.flatMap((f) => {
      const entrada = entradaCatalogo(f);
      return entrada ? [entrada] : [];
    }),
  };
  await kv.put(CLAVE_MANIFIESTO, JSON.stringify(manifiesto));
  return manifiesto;
}
