import type { NavigationError } from '@angular/router';

const MARCA = 'mh-recarga-version';
/** Mensajes de Chrome, Firefox y Safari cuando falla la descarga de un módulo. */
const MODULO_AUSENTE = /dynamically imported module|importing a module script|module script failed|MIME type/i;

/**
 * Tras publicar una versión, una pestaña abierta pide trozos que ya no existen y los
 * enlaces dejarían de responder. Se recarga en la ruta pedida, una sola vez por ruta
 * y minuto para no entrar en bucle si el fallo es otro (p. ej. sin conexión).
 */
export function recargarSiHayVersionNueva(
  fallo: Pick<NavigationError, 'error' | 'url'>,
  ir: (url: string) => void = (url) => location.assign(url),
  ahora = Date.now(),
): boolean {
  const mensaje = fallo.error instanceof Error ? fallo.error.message : String(fallo.error);
  if (!MODULO_AUSENTE.test(mensaje)) return false;
  try {
    const [url, momento] = (sessionStorage.getItem(MARCA) ?? '').split('|');
    if (url === fallo.url && ahora - Number(momento) < 60_000) return false;
    sessionStorage.setItem(MARCA, `${fallo.url}|${ahora}`);
  } catch {
    // Sin almacenamiento no se puede evitar el bucle: mejor no recargar.
    return false;
  }
  ir(fallo.url);
  return true;
}
