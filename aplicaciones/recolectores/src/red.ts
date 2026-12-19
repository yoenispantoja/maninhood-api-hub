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

/** Identificación del recolector ante las fuentes (sin datos personales). */
export const AGENTE_USUARIO = 'ManinHoodApiHub/0.2 (recolector de datos publicos; +https://maninhood-api-hub.pages.dev)';

export interface RespuestaTexto {
  estado: 200 | 304 | 404;
  texto: string;
  tipo: string;
  etag: string | null;
  ultimaModificacion: string | null;
  /** Cabecera Expires del proveedor (el recolector no vuelve a leer antes). */
  expira: string | null;
}

/**
 * Lectura segura de texto. Con `condicional` envía If-None-Match /
 * If-Modified-Since y devuelve 304 sin cuerpo si la fuente no cambió (ahorra
 * tráfico a ambos lados). `admitir404` sirve para robots.txt (ausente o redirigido = permitido).
 */
export async function obtenerTextoSeguro(
  url: string,
  opciones: OpcionesLectura & { condicional?: { etag: string | null; ultimaModificacion: string | null }; admitir404?: boolean },
): Promise<RespuestaTexto> {
  const destino = new URL(url);
  if (destino.protocol !== 'https:' || !opciones.hostsPermitidos.includes(destino.hostname) || destino.username || destino.password || (destino.port && destino.port !== '443')) {
    throw new ErrorRed(`Destino no permitido: ${destino.hostname}`, false);
  }
  const cabeceras: Record<string, string> = { 'User-Agent': AGENTE_USUARIO, ...opciones.cabeceras };
  if (opciones.condicional?.etag) cabeceras['If-None-Match'] = opciones.condicional.etag;
  if (opciones.condicional?.ultimaModificacion) cabeceras['If-Modified-Since'] = opciones.condicional.ultimaModificacion;
  const respuesta = await (opciones.fetch ?? fetch)(destino, {
    redirect: 'manual',
    signal: AbortSignal.timeout(opciones.timeoutMs),
    headers: cabeceras,
  }).catch((causa: unknown) => {
    throw new ErrorRed(causa instanceof Error && causa.name === 'TimeoutError' ? 'Tiempo de espera agotado' : 'Fallo de conexión', true);
  });
  const meta = { etag: respuesta.headers.get('ETag'), ultimaModificacion: respuesta.headers.get('Last-Modified'), expira: respuesta.headers.get('Expires') };
  if (respuesta.status === 304) return { estado: 304, texto: '', tipo: '', ...meta };
  // robots.txt que redirige a otra página (p. ej. api.wikimedia.org → documentación HTML): el
  // host no publica reglas propias. No se sigue la redirección (evita saltos de host) y se
  // trata como ausente, igual que un 404.
  if (opciones.admitir404 && (respuesta.status === 404 || (respuesta.status >= 300 && respuesta.status < 400))) return { estado: 404, texto: '', tipo: '', ...meta };
  if (respuesta.status >= 300 && respuesta.status < 400) throw new ErrorRed('Redirección no permitida: registra la URL final del feed', false);
  if (respuesta.status === 429 || respuesta.status >= 500) {
    const espera = Number(respuesta.headers.get('Retry-After'));
    throw new ErrorRed(`HTTP ${respuesta.status}`, true, Number.isFinite(espera) && espera > 0 ? espera : undefined);
  }
  if (!respuesta.ok) throw new ErrorRed(`HTTP ${respuesta.status}`, false);

  const tipo = respuesta.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase() ?? '';
  if (!opciones.tiposContenido.includes(tipo)) throw new ErrorRed(`Tipo de contenido no admitido: ${tipo || 'desconocido'}`, false);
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
  return { estado: 200, texto: new TextDecoder().decode(await new Blob(trozos).arrayBuffer()), tipo, ...meta };
}

export async function obtenerJsonSeguro(url: string, opciones: OpcionesLectura): Promise<unknown> {
  const { texto } = await obtenerTextoSeguro(url, { ...opciones, cabeceras: { Accept: 'application/json', ...opciones.cabeceras } });
  try {
    return JSON.parse(texto);
  } catch {
    throw new ErrorRed('JSON no válido', true);
  }
}
