/** Utilidades de respuesta: proyección de campos y ETag. */

export function proyectar(
  datos: Record<string, unknown>[],
  campos: readonly string[] | undefined,
  minimos: readonly string[],
): Record<string, unknown>[] {
  if (!campos) return datos;
  const elegidos = new Set([...minimos, ...campos]);
  return datos.map((item) => Object.fromEntries(Object.entries(item).filter(([clave]) => elegidos.has(clave))));
}

/** ETag fuerte derivado del cuerpo normalizado (incluye versión y vigencia). */
export async function calcularEtag(cuerpo: string): Promise<string> {
  const resumen = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cuerpo));
  const bytes = [...new Uint8Array(resumen).slice(0, 16)];
  return `"${btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')}"`;
}

export function coincideEtag(ifNoneMatch: string | undefined, etag: string): boolean {
  if (!ifNoneMatch) return false;
  return ifNoneMatch.split(',').some((v) => {
    const limpio = v.trim().replace(/^W\//, '');
    return limpio === etag || limpio === '*';
  });
}
