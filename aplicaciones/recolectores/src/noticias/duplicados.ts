import { plano } from './texto.js';

/**
 * Deduplicación entre fuentes: mismo id (enlace canónico) o titulares casi
 * iguales. Similitud de Sørensen–Dice sobre bigramas de caracteres del titular
 * normalizado; el umbral 0,84 replica el 84 % de Chismecitos (similar_text).
 */
export const UMBRAL_SIMILITUD = 0.84;

function bigramas(texto: string): Map<string, number> {
  const t = plano(texto).replace(/ /g, '');
  const mapa = new Map<string, number>();
  for (let i = 0; i < t.length - 1; i++) {
    const b = t.slice(i, i + 2);
    mapa.set(b, (mapa.get(b) ?? 0) + 1);
  }
  return mapa;
}

export function similitud(a: string, b: string): number {
  const ba = bigramas(a);
  const bb = bigramas(b);
  let total = 0;
  let comunes = 0;
  for (const n of ba.values()) total += n;
  for (const [bigrama, n] of bb) {
    total += n;
    comunes += Math.min(n, ba.get(bigrama) ?? 0);
  }
  return total === 0 ? (plano(a) === plano(b) ? 1 : 0) : (2 * comunes) / total;
}

/**
 * Conserva la primera aparición en el orden recibido (el llamador ordena por
 * fecha, la más antigua primero, para quedarse con quien publicó antes).
 */
export function deduplicar<T extends { id: string; titulo: string }>(elementos: readonly T[]): { unicos: T[]; duplicados: { elemento: T; de: string }[] } {
  const unicos: T[] = [];
  const duplicados: { elemento: T; de: string }[] = [];
  const ids = new Set<string>();
  for (const e of elementos) {
    if (ids.has(e.id)) {
      duplicados.push({ elemento: e, de: e.id });
      continue;
    }
    const parecido = unicos.find((u) => similitud(u.titulo, e.titulo) >= UMBRAL_SIMILITUD);
    if (parecido) {
      duplicados.push({ elemento: e, de: parecido.id });
      continue;
    }
    ids.add(e.id);
    unicos.push(e);
  }
  return { unicos, duplicados };
}
