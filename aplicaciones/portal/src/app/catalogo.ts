import { Injectable, signal } from '@angular/core';
import { URL_API } from './nucleo/configuracion';

/**
 * Catálogo del portal. La fuente de verdad son las fichas del motor, que la API
 * expone en GET /catalogo (público, sin clave): solo aparecen los servicios
 * publicados y los marcados «próximamente». La lista estática de abajo es solo
 * el respaldo mientras carga o si la API no responde (portal estático sin red).
 */
export type EstadoCatalogo = 'disponible' | 'datos-de-prueba' | 'proximamente';

export interface EntradaCatalogo {
  slug: string;
  nombre: string;
  categoria: string;
  descripcion: string;
  estado: EstadoCatalogo;
  /** false si el servicio no tiene widget (desde la ficha); el respaldo no lo indica. */
  widget?: boolean;
}

/**
 * Respaldo estático (sin red): refleja las fichas iniciales del motor y no afirma nada que la
 * API no confirme. El estado definitivo (disponible, solo datos de prueba, próximamente) lo
 * dan siempre las fichas publicadas al responder GET /catalogo.
 */
export const catalogo: EntradaCatalogo[] = [
  { slug: 'hora', nombre: 'Hora mundial', categoria: 'Utilidades', descripcion: 'Hora actual en hasta 4 zonas horarias IANA, calculada al momento.', estado: 'disponible' },
  { slug: 'paises', nombre: 'Países', categoria: 'Utilidades', descripcion: 'Datos básicos de países: capital, continente, moneda, idiomas y prefijo telefónico.', estado: 'disponible' },
  { slug: 'ciudades', nombre: 'Ciudades', categoria: 'Utilidades', descripcion: 'Ciudades del mundo con región, población y zona horaria.', estado: 'disponible' },
  { slug: 'codigos-postales', nombre: 'Códigos postales', categoria: 'Utilidades', descripcion: 'Códigos postales por país, con su lugar y región.', estado: 'disponible' },
  { slug: 'efemerides', nombre: 'Efemérides', categoria: 'Calendario', descripcion: 'Efemérides de un día en una línea: destacadas, acontecimientos, nacimientos, fallecimientos y hechos de Cuba.', estado: 'disponible' },
  { slug: 'divisas', nombre: 'Divisas', categoria: 'Economía', descripcion: 'Tasas oficiales del Banco Central de Cuba en CUP por unidad y tasas informales publicadas por CiberCuba.', estado: 'disponible' },
  { slug: 'noticias', nombre: 'Noticias', categoria: 'Actualidad', descripcion: 'Titulares de Cuba, deportes e internacional de fuentes aprobadas: titular, resumen breve y enlace al original.', estado: 'disponible' },
  { slug: 'tiempo', nombre: 'Tiempo', categoria: 'Clima', descripcion: 'Pronóstico de las próximas 24 o 48 horas para un catálogo de ciudades.', estado: 'disponible' },
  { slug: 'apagones', nombre: 'Apagones', categoria: 'Actualidad', descripcion: 'Situación eléctrica de Cuba: parte nacional del SEN, estado de la red e incidencias recientes.', estado: 'disponible' },
  { slug: 'marcadores', nombre: 'Marcadores', categoria: 'Entretenimiento', descripcion: 'Partidos y resultados de fútbol europeo, NBA, MLB y NFL, incluidos los que se juegan ahora. Un marcador desconocido es null, nunca 0-0.', estado: 'proximamente' },
  { slug: 'noticias-deportes', nombre: 'Noticias de deportes', categoria: 'Actualidad', descripcion: 'Titulares deportivos en español por deporte (béisbol, fútbol, baloncesto, boxeo, tenis, atletismo), con su fuente y enlace al original.', estado: 'proximamente' },
  { slug: 'beisbol-cubano', nombre: 'Béisbol cubano', categoria: 'Entretenimiento', descripcion: 'Posiciones y estadísticas de la Serie Nacional: líderes, bateo, pitcheo y fildeo por jugador. Un dato no publicado es null, nunca 0.', estado: 'proximamente' },
  { slug: 'horoscopo', nombre: 'Horóscopo', categoria: 'Entretenimiento', descripcion: 'Texto diario por signo, de redacción propia y etiquetado como entretenimiento: no es una predicción.', estado: 'disponible' },
];

export const textoEstado: Record<EstadoCatalogo, string> = {
  disponible: 'Disponible',
  'datos-de-prueba': 'Solo datos de prueba',
  proximamente: 'Próximamente',
};

interface RespuestaCatalogo {
  exito: boolean;
  datos?: { id: string; nombre: string; dominio: string; descripcion: string; estado: EstadoCatalogo; widget: boolean }[];
}

@Injectable({ providedIn: 'root' })
export class ServicioCatalogo {
  /** Empieza con el respaldo para pintar al instante; se sustituye al responder la API. */
  readonly entradas = signal<EntradaCatalogo[]>(catalogo);
  /** 'api' cuando la lista viene de las fichas publicadas; 'respaldo' si no. */
  readonly origen = signal<'respaldo' | 'api'>('respaldo');
  private cargado = false;

  cargar(): void {
    if (this.cargado) return;
    this.cargado = true;
    fetch(`${URL_API}/catalogo`, { signal: AbortSignal.timeout(5000) })
      .then((r) => (r.ok ? (r.json() as Promise<RespuestaCatalogo>) : Promise.reject(new Error(String(r.status)))))
      .then((r) => {
        if (!r.exito || !Array.isArray(r.datos)) return;
        this.entradas.set(r.datos.map((d) => ({ slug: d.id, nombre: d.nombre, categoria: d.dominio, descripcion: d.descripcion, estado: d.estado, widget: d.widget })));
        this.origen.set('api');
      })
      .catch(() => undefined); // se queda el respaldo; la página no falla por esto
  }
}
