import { esquemaConsultaNoticias, esquemaInstantaneaNoticias, frescuraNoticia, type Noticia } from '@maninhood/contratos';
import type { z } from 'zod';
import { evaluarFrescura } from '../almacenamiento/frescura.js';
import { claveInstantanea } from '../almacenamiento/instantaneas-kv.js';
import type { DefinicionServicio, ErrorServicio } from './tipos.js';

type ConsultaNoticias = z.output<typeof esquemaConsultaNoticias>;
const SIN_DATOS: ErrorServicio = { estado: 503, codigo: 'DATOS_NO_DISPONIBLES', mensaje: 'No hay una edición de noticias disponible.' };

/** Minúsculas y sin tildes: la búsqueda no distingue «béisbol» de «beisbol». */
export const plano = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function coincide(n: Noticia, c: Pick<ConsultaNoticias, 'fuente' | 'etiqueta' | 'fecha'>, q: string | null): boolean {
  if (c.fuente && n.fuente.id !== c.fuente) return false;
  if (c.etiqueta && !n.etiquetas.includes(c.etiqueta)) return false;
  if (c.fecha && !n.fechaPublicacion.startsWith(c.fecha)) return false;
  return !q || plano(`${n.titulo} ${n.resumen ?? ''}`).includes(q);
}

/**
 * Lee la edición ya publicada en KV (portada o una categoría) y filtra en
 * memoria. La frescura se calcula al servir para que la instantánea no cambie
 * (ni se reescriba) solo porque pasa el tiempo.
 */
export const servicioNoticias: DefinicionServicio<ConsultaNoticias> = {
  contrato: 'noticias',
  camposMinimos: ['id', 'enlace'],
  esquemaConsulta: esquemaConsultaNoticias,
  async resolver(consulta, { instantaneas, reloj }, servicio) {
    const bruta = await instantaneas.leer(claveInstantanea(servicio, consulta.categoria ?? 'portada'));
    if (bruta === null) return SIN_DATOS;
    const analizada = esquemaInstantaneaNoticias.safeParse(bruta);
    if (!analizada.success) {
      console.error('Edición de noticias no válida', { segmento: consulta.categoria ?? 'portada' });
      return SIN_DATOS;
    }
    const instantanea = analizada.data;
    const ahora = reloj.ahora();
    const frescura = evaluarFrescura(instantanea, ahora);
    if (!frescura.servible) return SIN_DATOS;

    const q = consulta.q ? plano(consulta.q) : null;
    const filtradas = instantanea.datos.filter((n) => coincide(n, consulta, q));
    const cantidad = consulta.cantidad ?? 20;
    const pagina = consulta.pagina ?? 1;
    const datos = filtradas
      .slice((pagina - 1) * cantidad, pagina * cantidad)
      .map((n) => ({ ...n, frescura: frescuraNoticia(n.fechaPublicacion, ahora) }));
    return {
      datos,
      metadatos: {
        fuentes: instantanea.fuentes,
        fechaActualizacion: instantanea.fechaActualizacion,
        fechaCaducidad: instantanea.fechaCaducidad,
        desactualizado: frescura.desactualizado,
        versionDatos: instantanea.versionDatos,
        ...(frescura.advertencias.length > 0 && { advertencias: frescura.advertencias }),
        paginacion: { pagina, cantidad: datos.length, hayMas: pagina * cantidad < filtradas.length },
      },
    };
  },
};
