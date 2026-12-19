import type { CategoriaNoticia, Regla } from '@maninhood/contratos';
import { plano } from './texto.js';

/**
 * Clasificación transparente por reglas configurables (sin IA de pago). Cada
 * regla «palabra» suma su peso a una categoría si alguna de sus alternativas
 * aparece como palabra completa; las de «fuente» suman a todas las noticias de
 * esa fuente; las de «exclusion» descartan el titular. Las alternativas se
 * escapan: nunca se ejecutan expresiones regulares escritas por el operador.
 */

const escapar = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function patron(valor: string): RegExp | null {
  const alternativas = valor
    .split('|')
    .map((a) => {
      const prefijo = a.trim().endsWith('*');
      const base = plano(a.replace(/\*+$/, ''));
      return base ? `${escapar(base).replace(/ /g, '\\s+')}${prefijo ? '\\S*' : ''}` : '';
    })
    .filter(Boolean);
  return alternativas.length ? new RegExp(`(?:^|\\s)(?:${alternativas.join('|')})(?=\\s|$)`) : null;
}

export interface Clasificador {
  excluida(titulo: string): boolean;
  clasificar(texto: { titulo: string; resumen: string | null }, fuente: { id: string; categorias: readonly CategoriaNoticia[]; etiquetas: readonly string[] }): {
    categorias: CategoriaNoticia[];
    etiquetas: string[];
  };
}

/** Umbral de puntuación para asignar una categoría (las pistas de la fuente puntúan 2). */
const UMBRAL = 2;
const PESO_PISTA_FUENTE = 2;

export function crearClasificador(reglas: readonly Regla[]): Clasificador {
  const activas = reglas.filter((r) => r.activa);
  const exclusiones = activas.filter((r) => r.tipo === 'exclusion').flatMap((r) => patron(r.valor) ?? []);
  const palabras = activas.filter((r) => r.tipo === 'palabra').flatMap((r) => {
    const p = patron(r.valor);
    return p && r.categoria ? [{ p, categoria: r.categoria, etiqueta: r.etiqueta, peso: r.peso }] : [];
  });
  const porFuente = activas.filter((r) => r.tipo === 'fuente');

  return {
    excluida: (titulo) => {
      const t = plano(titulo);
      return exclusiones.some((p) => p.test(t));
    },
    clasificar({ titulo, resumen }, fuente) {
      const texto = plano(`${titulo} ${resumen ?? ''}`);
      const puntos = new Map<CategoriaNoticia, number>();
      const etiquetas = new Set(fuente.etiquetas);
      const sumar = (c: CategoriaNoticia, p: number) => puntos.set(c, (puntos.get(c) ?? 0) + p);
      for (const c of fuente.categorias) sumar(c, PESO_PISTA_FUENTE);
      for (const r of porFuente) {
        if (r.valor === fuente.id && r.categoria) {
          sumar(r.categoria, r.peso);
          if (r.etiqueta) etiquetas.add(r.etiqueta);
        }
      }
      for (const r of palabras) {
        if (r.p.test(texto)) {
          sumar(r.categoria, r.peso);
          if (r.etiqueta) etiquetas.add(r.etiqueta);
        }
      }
      const categorias = [...puntos.entries()]
        .filter(([, p]) => p >= UMBRAL)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 4)
        .map(([c]) => c);
      return { categorias: categorias.length ? categorias : ['general'], etiquetas: [...etiquetas].slice(0, 8) };
    },
  };
}
