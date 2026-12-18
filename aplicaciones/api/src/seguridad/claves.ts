/**
 * Formato, generación y hash de API Keys (06-SEGURIDAD-Y-CUOTAS).
 * En D1 solo se guarda el HMAC; la clave completa se muestra una única vez.
 */

export type TipoClave = 'privada' | 'publica';

const PREFIJOS: Record<TipoClave, string> = { privada: 'mhhub_live_', publica: 'mhhub_pub_' };
// 32 bytes (256 bits) para privadas y 24 bytes (192 bits) para públicas, en base64url.
const BYTES: Record<TipoClave, number> = { privada: 32, publica: 24 };
const PATRON = /^mhhub_(live|pub)_[A-Za-z0-9_-]{32,43}$/;

/** Comprueba el formato antes de tocar D1: descarta basura sin coste de consulta. */
export function tipoDeClave(texto: string): TipoClave | null {
  const coincidencia = PATRON.exec(texto);
  if (!coincidencia) return null;
  return coincidencia[1] === 'live' ? 'privada' : 'publica';
}

function base64Url(bytes: Uint8Array): string {
  let binario = '';
  for (const byte of bytes) binario += String.fromCharCode(byte);
  return btoa(binario).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function generarClave(tipo: TipoClave): string {
  const bytes = crypto.getRandomValues(new Uint8Array(BYTES[tipo]));
  return PREFIJOS[tipo] + base64Url(bytes);
}

/**
 * Prefijo que se puede mostrar en el panel: tipo + 8 caracteres. Se mide desde el
 * prefijo fijo porque el sufijo base64url también puede contener «_».
 */
export function prefijoVisible(clave: string): string {
  const fijo = /^mhhub_(?:live|pub)_/.exec(clave)?.[0] ?? '';
  return clave.slice(0, fijo.length + 8);
}

// La CryptoKey derivada del secreto es inmutable: reutilizarla ahorra CPU por petición.
const clavesHmac = new Map<string, Promise<CryptoKey>>();

export async function hashClave(clave: string, secreto: string): Promise<string> {
  let claveHmac = clavesHmac.get(secreto);
  if (!claveHmac) {
    claveHmac = crypto.subtle.importKey('raw', new TextEncoder().encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, [
      'sign',
    ]);
    clavesHmac.set(secreto, claveHmac);
  }
  const firma = await crypto.subtle.sign('HMAC', await claveHmac, new TextEncoder().encode(clave));
  return [...new Uint8Array(firma)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
