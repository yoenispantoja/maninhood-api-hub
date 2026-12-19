import { MAX_RESUMEN, MAX_TITULO, type FuenteNoticias } from '@maninhood/contratos';
import type { ElementoFeed } from './feed.js';
import { enlaceCanonico, idNoticia, recortar } from './texto.js';

/**
 * CONSTRUIR (1/2): convierte elementos de feed en noticias normalizadas o los
 * rechaza con un motivo legible (se muestra en «probar fuente»). Reglas tomadas
 * de Chismecitos: titular, enlace https y fecha obligatorios; ventana reciente
 * sin fechas futuras; como mucho 16 por fuente y lectura.
 */

export const VENTANA_HORAS = 48;
export const TOLERANCIA_FUTURO_MS = 10 * 60_000;
export const MAX_POR_FUENTE = 16;

export interface NoticiaRecopilada {
  id: string;
  fuenteId: string;
  titulo: string;
  resumen: string | null;
  enlace: string;
  fechaPublicacion: string;
  idioma: string;
  etiquetas: string[];
  imagen: string | null;
}

export interface Rechazo {
  titulo: string;
  motivo: string;
}

type FuenteMinima = Pick<FuenteNoticias, 'id' | 'idioma' | 'usoPermitido' | 'permiteImagen'>;

const IMAGEN_NO_VALIDA = /gravatar\.com|pixel|1x1|spacer|tracking/i;

function imagenPermitida(url: string | null, fuente: FuenteMinima): string | null {
  if (!fuente.permiteImagen || !url) return null;
  const canonica = enlaceCanonico(url);
  return canonica && !IMAGEN_NO_VALIDA.test(canonica) && canonica.length <= 2000 ? canonica : null;
}

/** Etiquetas del propio feed convertidas a slug (solo las cortas y útiles). */
function etiquetasDelFeed(categorias: readonly string[]): string[] {
  return [
    ...new Set(
      categorias
        .map((c) => c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''))
        .filter((c) => c.length >= 2 && c.length <= 30),
    ),
  ].slice(0, 4);
}

export async function normalizarElementos(
  elementos: readonly ElementoFeed[],
  fuente: FuenteMinima,
  ahora: Date,
  excluida: (titulo: string) => boolean,
  idiomaFeed: string | null,
): Promise<{ aceptados: NoticiaRecopilada[]; rechazados: Rechazo[] }> {
  const aceptados: NoticiaRecopilada[] = [];
  const rechazados: Rechazo[] = [];
  const desde = ahora.getTime() - VENTANA_HORAS * 3_600_000;
  const hasta = ahora.getTime() + TOLERANCIA_FUTURO_MS;
  const idioma = /^[a-z]{2}/.exec((idiomaFeed ?? '').toLowerCase())?.[0] ?? fuente.idioma;
  const vistos = new Set<string>();

  for (const e of elementos) {
    const titulo = recortar(e.titulo, MAX_TITULO);
    const rechazar = (motivo: string) => rechazados.push({ titulo: titulo || '(sin titular)', motivo });
    if (!titulo) { rechazar('Sin titular'); continue; }
    const enlace = e.enlace ? enlaceCanonico(e.enlace) : null;
    if (!enlace) { rechazar('Sin enlace https válido'); continue; }
    const ms = e.fecha ? Date.parse(e.fecha) : Number.NaN;
    if (Number.isNaN(ms)) { rechazar('Sin fecha de publicación legible'); continue; }
    if (ms > hasta) { rechazar('Fecha en el futuro'); continue; }
    if (ms < desde) { rechazar(`Más antigua que ${VENTANA_HORAS} h`); continue; }
    if (excluida(titulo)) { rechazar('Titular excluido por una regla de exclusión'); continue; }
    const id = await idNoticia(enlace);
    if (vistos.has(id)) { rechazar('Repetida dentro del mismo feed'); continue; }
    vistos.add(id);
    const resumen = fuente.usoPermitido === 'titular_enlace_resumen' && e.descripcion ? recortar(e.descripcion, MAX_RESUMEN) : null;
    aceptados.push({
      id,
      fuenteId: fuente.id,
      titulo,
      // Un resumen idéntico al titular no aporta nada.
      resumen: resumen && resumen !== titulo ? resumen : null,
      enlace,
      fechaPublicacion: new Date(ms).toISOString(),
      idioma,
      etiquetas: etiquetasDelFeed(e.categorias),
      imagen: imagenPermitida(e.imagen, fuente),
    });
  }

  aceptados.sort((a, b) => b.fechaPublicacion.localeCompare(a.fechaPublicacion));
  for (const sobrante of aceptados.splice(MAX_POR_FUENTE)) rechazados.push({ titulo: sobrante.titulo, motivo: `Supera el máximo de ${MAX_POR_FUENTE} por fuente` });
  return { aceptados, rechazados };
}
