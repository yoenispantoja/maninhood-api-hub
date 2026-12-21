import { Injectable, signal } from '@angular/core';
import { ARCHIVO_CLAVE_LOCAL, CLAVE_PUBLICA_PORTAL } from './configuracion';

const FORMATO = /^mhhub_pub_[A-Za-z0-9_-]{32,43}$/;

/**
 * Clave PÚBLICA con la que el portal consulta la API para sus widgets y la consola.
 * Es pública por diseño (revocable y limitada al origen del portal); jamás se usa
 * una clave privada en el navegador. En staging viene de la configuración; en local
 * la escribe la semilla en un archivo ignorado por Git. `lista` indica que ya se
 * intentó obtenerla, para no pintar widgets (que exigen clave) antes de tiempo.
 */
@Injectable({ providedIn: 'root' })
export class ServicioClavePortal {
  readonly clave = signal<string | null>(CLAVE_PUBLICA_PORTAL);
  readonly lista = signal(CLAVE_PUBLICA_PORTAL !== null || ARCHIVO_CLAVE_LOCAL === null);

  constructor() {
    if (CLAVE_PUBLICA_PORTAL !== null || ARCHIVO_CLAVE_LOCAL === null) return;
    fetch(ARCHIVO_CLAVE_LOCAL, { signal: AbortSignal.timeout(3000) })
      .then((r) => (r.ok ? (r.json() as Promise<{ clavePublica?: string }>) : null))
      .then((contenido) => {
        if (contenido?.clavePublica && FORMATO.test(contenido.clavePublica)) this.clave.set(contenido.clavePublica);
      })
      .catch(() => undefined) // sin archivo (o con la página de respaldo del servidor): no hay clave
      .finally(() => this.lista.set(true));
  }
}
