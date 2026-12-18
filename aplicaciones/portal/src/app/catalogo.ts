/**
 * Catálogo estático del portal (03-CATALOGO). Los servicios implementados toman
 * su estado del contrato OpenAPI; los «próximamente» se listan aquí sin datos.
 */
export type EstadoCatalogo = 'disponible' | 'datos-de-prueba' | 'proximamente';

export interface EntradaCatalogo {
  slug: string;
  nombre: string;
  categoria: 'Utilidades' | 'Calendario' | 'Economía' | 'Actualidad' | 'Clima' | 'Entretenimiento';
  descripcion: string;
  estado: EstadoCatalogo;
}

export const catalogo: EntradaCatalogo[] = [
  { slug: 'hora', nombre: 'Hora mundial', categoria: 'Utilidades', descripcion: 'Hora actual en hasta 4 zonas horarias IANA, calculada al momento.', estado: 'disponible' },
  { slug: 'efemerides', nombre: 'Efemérides', categoria: 'Calendario', descripcion: 'Acontecimientos de un día del año, con filtro por categoría.', estado: 'datos-de-prueba' },
  { slug: 'divisas', nombre: 'Divisas', categoria: 'Economía', descripcion: 'Tipos de cambio de referencia del mercado internacional.', estado: 'datos-de-prueba' },
  { slug: 'tiempo', nombre: 'Meteorología', categoria: 'Clima', descripcion: 'Pronóstico de 1 a 7 días para un catálogo de ciudades.', estado: 'proximamente' },
  { slug: 'noticias', nombre: 'Noticias', categoria: 'Actualidad', descripcion: 'Titulares de fuentes con permiso de redistribución.', estado: 'proximamente' },
  { slug: 'deportes', nombre: 'Deportes', categoria: 'Actualidad', descripcion: 'Agenda y resultados por competición (béisbol, fútbol, baloncesto).', estado: 'proximamente' },
  { slug: 'bolita', nombre: 'Bolita cubana', categoria: 'Entretenimiento', descripcion: 'Resultados informativos de tiradas publicadas, solo con fuente autorizada.', estado: 'proximamente' },
  { slug: 'horoscopo', nombre: 'Horóscopo', categoria: 'Entretenimiento', descripcion: 'Texto diario por signo, etiquetado como entretenimiento.', estado: 'proximamente' },
];

export const textoEstado: Record<EstadoCatalogo, string> = {
  disponible: 'Disponible',
  'datos-de-prueba': 'Solo datos de prueba',
  proximamente: 'Próximamente',
};
