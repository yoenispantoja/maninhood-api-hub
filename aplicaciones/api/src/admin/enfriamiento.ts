import type { Context } from 'hono';
import type { Entorno } from '../tipos.js';
import { errorAdmin } from './respuestas.js';

/**
 * Enfriamiento de acciones caras de la administración (cada una dispara lecturas
 * a terceros o escrituras en KV). Se apoya en la auditoría, que ya registra cada
 * acción con su fecha: no hace falta otra tabla. Devuelve una respuesta 429 lista
 * si la misma acción sobre el mismo objeto se hizo hace menos de `segundos`.
 */
export async function enfriamiento(c: Context<Entorno>, tipo: string, objeto: string | null, segundos: number): Promise<Response | null> {
  const ahora = c.var.deps.reloj.ahora();
  const desde = new Date(ahora.getTime() - segundos * 1000).toISOString();
  const ultima = await c.env.REGISTRO_D1.prepare('SELECT fecha FROM eventos_auditoria WHERE tipo = ? AND objeto_id IS ? AND fecha > ? ORDER BY fecha DESC LIMIT 1')
    .bind(tipo, objeto, desde)
    .first<{ fecha: string }>();
  if (!ultima) return null;
  const espera = Math.max(1, Math.ceil((Date.parse(ultima.fecha) + segundos * 1000 - ahora.getTime()) / 1000));
  c.header('Retry-After', String(espera));
  return errorAdmin(c, 429, 'ACCION_EN_ENFRIAMIENTO', `Esta acción se ejecutó hace poco. Vuelve a intentarlo en ${espera} s.`);
}

export const ENFRIAMIENTO_PROBAR_S = 60;
export const ENFRIAMIENTO_EJECUTAR_S = 300;
export const ENFRIAMIENTO_PUBLICAR_S = 60;
export const ENFRIAMIENTO_APROBAR_MASIVO_S = 30;
export const ENFRIAMIENTO_RECOPILAR_PUBLICAR_S = 120;
