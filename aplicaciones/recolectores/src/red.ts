/**
 * Lectura segura de proveedores (06-SEGURIDAD, SSRF): solo HTTPS, solo hosts
 * de la lista aprobada, sin seguir redirecciones, con timeout, tamaño máximo y
 * tipo de contenido. Nunca recibe URLs construidas con datos de consumidores.
 */
export class ErrorRed extends Error {
  constructor(
    mensaje: string,
    readonly reintentable: boolean,
    readonly reintentarEnSegundos?: number,
  ) {
    super(mensaje);
    this.name = 'ErrorRed';
  }
}

interface OpcionesLectura {
  hostsPermitidos: readonly string[];
  timeoutMs: number;
  maximoBytes: number;
  tiposContenido: readonly string[];
  cabeceras?: Record<string, string>;
  fetch?: typeof fetch;
}

export async function obtenerJsonSeguro(url: string, opciones: OpcionesLectura): Promise<unknown> {
  const destino = new URL(url);
  if (destino.protocol !== 'https:' || !opciones.hostsPermitidos.includes(destino.hostname) || destino.username || destino.password) {
    throw new ErrorRed(`Destino no permitido: ${destino.hostname}`, false);
  }
  const respuesta = await (opciones.fetch ?? fetch)(destino, {
    redirect: 'manual',
    signal: AbortSignal.timeout(opciones.timeoutMs),
    headers: { Accept: 'application/json', ...opciones.cabeceras },
  }).catch((causa: unknown) => {
    throw new ErrorRed(causa instanceof Error && causa.name === 'TimeoutError' ? 'Tiempo de espera agotado' : 'Fallo de conexión', true);
  });

  if (respuesta.status >= 300 && respuesta.status < 400) throw new ErrorRed('Redirección no permitida', false);
  if (respuesta.status === 429 || respuesta.status >= 500) {
    const espera = Number(respuesta.headers.get('Retry-After'));
    throw new ErrorRed(`HTTP ${respuesta.status}`, true, Number.isFinite(espera) && espera > 0 ? espera : undefined);
  }
  if (!respuesta.ok) throw new ErrorRed(`HTTP ${respuesta.status}`, false);

  const tipo = respuesta.headers.get('Content-Type')?.split(';')[0]?.trim() ?? '';
  if (!opciones.tiposContenido.includes(tipo)) throw new ErrorRed(`Tipo de contenido no admitido: ${tipo}`, false);
  const declarado = Number(respuesta.headers.get('Content-Length'));
  if (declarado > opciones.maximoBytes) throw new ErrorRed('Respuesta demasiado grande', false);

  // Se lee por trozos para cortar aunque Content-Length mienta o falte.
  const lector = respuesta.body?.getReader();
  const trozos: Uint8Array[] = [];
  let total = 0;
  while (lector) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > opciones.maximoBytes) {
      await lector.cancel();
      throw new ErrorRed('Respuesta demasiado grande', false);
    }
    trozos.push(value);
  }
  const texto = new TextDecoder().decode(await new Blob(trozos).arrayBuffer());
  try {
    return JSON.parse(texto);
  } catch {
    throw new ErrorRed('JSON no válido', true);
  }
}
