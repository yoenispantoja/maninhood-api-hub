import { Injectable, signal } from '@angular/core';
import { URL_API } from '../../nucleo/configuracion';

const CLAVE_SESION = 'mh-admin-token';

/** Error de /admin/v1 con el código y el mensaje que devuelve la API. */
export class ErrorAdmin extends Error {
  constructor(
    readonly estado: number,
    readonly codigo: string,
    mensaje: string,
    readonly detalles?: { campo: string; mensaje: string }[],
  ) {
    super(mensaje);
  }
}

/**
 * Cliente del panel. El token (SECRETO_ADMIN) vive solo en sessionStorage de esta
 * pestaña: se borra al cerrarla, nunca va a localStorage, cookies ni a la URL.
 */
@Injectable({ providedIn: 'root' })
export class ClienteAdmin {
  readonly token = signal<string | null>(this.leer());

  private leer(): string | null {
    try {
      return sessionStorage.getItem(CLAVE_SESION);
    } catch {
      return null;
    }
  }

  /** Comprueba el token contra /sesion y solo lo guarda si es válido. */
  async entrar(token: string): Promise<void> {
    await this.pedir('GET', '/sesion', undefined, token);
    sessionStorage.setItem(CLAVE_SESION, token);
    this.token.set(token);
  }

  salir(): void {
    sessionStorage.removeItem(CLAVE_SESION);
    this.token.set(null);
  }

  async pedir<T>(metodo: 'GET' | 'POST' | 'PUT' | 'DELETE', ruta: string, cuerpo?: unknown, token = this.token()): Promise<T> {
    if (!token) throw new ErrorAdmin(401, 'SIN_SESION', 'Inicia sesión con el token de administración.');
    let respuesta: Response;
    try {
      respuesta = await fetch(`${URL_API}/admin/v1${ruta}`, {
        method: metodo,
        headers: { Authorization: `Bearer ${token}`, ...(cuerpo !== undefined && { 'Content-Type': 'application/json' }) },
        ...(cuerpo !== undefined && { body: JSON.stringify(cuerpo) }),
        cache: 'no-store',
      });
    } catch {
      throw new ErrorAdmin(0, 'SIN_CONEXION', 'No se pudo contactar con la API. ¿Está en marcha?');
    }
    const json = (await respuesta.json().catch(() => null)) as { exito: boolean; datos?: T; error?: { codigo: string; mensaje: string; detalles?: { campo: string; mensaje: string }[] } } | null;
    if (!respuesta.ok || !json?.exito) {
      // Un token caducado o revocado cierra la sesión del panel.
      if (respuesta.status === 401 && token === this.token()) this.salir();
      throw new ErrorAdmin(respuesta.status, json?.error?.codigo ?? 'ERROR', json?.error?.mensaje ?? `Error HTTP ${respuesta.status}`, json?.error?.detalles);
    }
    return json.datos as T;
  }
}

/** Texto legible de un error para mostrar en el panel. */
export function mensajeDeError(error: unknown): string {
  if (error instanceof ErrorAdmin) {
    const detalles = error.detalles?.map((d) => `${d.campo || 'cuerpo'}: ${d.mensaje}`).join(' · ');
    return detalles ? `${error.message} (${detalles})` : error.message;
  }
  return 'Error inesperado.';
}
