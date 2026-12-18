import { ErrorRed } from './red.js';

const ESPERA_MAXIMA_S = 30;

/**
 * Reintentos acotados (máx. 2) con espera exponencial y jitter. Si el proveedor
 * pide esperar más de lo razonable (Retry-After), se abandona en vez de
 * bloquear el ciclo: el último válido sigue publicado (T16).
 */
export async function conReintentos<T>(
  operacion: () => Promise<T>,
  maximoReintentos: number,
  esperar: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<T> {
  for (let intento = 0; ; intento++) {
    try {
      return await operacion();
    } catch (error) {
      const reintentable = !(error instanceof ErrorRed) || error.reintentable;
      if (!reintentable || intento >= maximoReintentos) throw error;
      const pedida = error instanceof ErrorRed ? error.reintentarEnSegundos : undefined;
      if (pedida !== undefined && pedida > ESPERA_MAXIMA_S) throw error;
      const base = pedida ?? 2 ** intento;
      await esperar((base + Math.random()) * 1000);
    }
  }
}
