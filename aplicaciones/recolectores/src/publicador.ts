/**
 * Publicación de instantáneas (05-DATOS-Y-CACHE): una escritura completa por
 * clave, sin mezclar versiones. Antes de sustituir, la versión vigente se copia
 * a `respaldo:` para poder volver atrás. Si no hay cambios, no se escribe.
 */
export interface ResultadoPublicacion {
  publicada: boolean;
  escrituras: number;
}

export async function publicar(
  kv: KVNamespace,
  servicio: string,
  segmento: string,
  instantanea: { versionDatos: string },
  /** Con `respaldo: false` no se copia la versión anterior (ahorra una escritura KV en datos que cambian cada pocas horas). */
  opciones: { respaldo?: boolean } = {},
): Promise<ResultadoPublicacion> {
  const claveDatos = `datos:1:${servicio}:${segmento}`;
  const actual = await kv.get(claveDatos);
  if (actual !== null) {
    const previa = JSON.parse(actual) as { versionDatos?: string };
    if (previa.versionDatos === instantanea.versionDatos) return { publicada: false, escrituras: 0 };
    if (opciones.respaldo !== false) await kv.put(`respaldo:1:${servicio}:${segmento}`, actual);
  }
  await kv.put(claveDatos, JSON.stringify(instantanea));
  return { publicada: true, escrituras: actual === null || opciones.respaldo === false ? 1 : 2 };
}

/** Huella corta y estable de los datos para versionDatos (detecta «sin cambios»). */
export async function huella(datos: unknown): Promise<string> {
  const resumen = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(datos)));
  return [...new Uint8Array(resumen).slice(0, 6)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
