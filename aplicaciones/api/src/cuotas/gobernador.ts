import { DurableObject } from 'cloudflare:workers';

/**
 * Gobernador central de cuotas (Durable Object con SQLite).
 *
 * Fase 0: solo demuestra que el almacenamiento SQLite del objeto funciona en
 * local. La contabilización atómica por aplicación/global llega en Fase 1.
 */
export class GobernadorCuotas extends DurableObject<Env> {
  /** Devuelve true si el SQLite interno responde. */
  async diagnostico(): Promise<boolean> {
    const fila = this.ctx.storage.sql.exec<{ uno: number }>('SELECT 1 AS uno').one();
    return fila.uno === 1;
  }
}
