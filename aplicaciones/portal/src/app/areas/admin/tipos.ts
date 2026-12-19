/**
 * Formas de las respuestas de /admin/v1 que usa el panel. Son un reflejo mínimo de
 * los esquemas de paquetes/contratos (el portal no depende de Zod para no engordar
 * el bundle); las pruebas de la API garantizan el contrato real.
 */
export type Ciclo = 'borrador' | 'en_pruebas' | 'publicado' | 'pausado';
export type EstadoFuente = 'pendiente' | 'aprobado' | 'rechazado' | 'pausado';

export interface Ficha {
  id: string;
  nombre: string;
  dominio: string;
  descripcion: string;
  contrato: string;
  filtros: string[];
  origen: 'catalogo' | 'calculo' | 'externa' | 'recopilacion';
  fuente: { nombre: string; licencia: string; urlTerminos: string | null; atribucion: string; estado: string; notas: string };
  frescura: { actualizacionMinutos: number | null; vigenciaHoras: number; antiguedadMaximaHoras: number };
  ciclo: Ciclo;
  visibilidad: 'oculto' | 'proximamente' | 'visible';
  widget: boolean;
  datosDePrueba: boolean;
  unidades: number;
  actualizadoEn: string;
  // Contexto que añade la API:
  contratoRegistrado: boolean;
  filtrosDisponibles: string[];
  transiciones: Ciclo[];
}

export type Recomendacion = 'recomendada' | 'con_reservas' | 'no_recomendada';

export interface Fuente {
  id: string;
  nombre: string;
  editor: string;
  urlFeed: string;
  urlSitio: string;
  urlTerminos: string | null;
  formato: 'auto' | 'rss' | 'atom' | 'jsonfeed';
  idioma: string;
  categorias: string[];
  etiquetas: string[];
  usoPermitido: 'titular_enlace' | 'titular_enlace_resumen';
  permiteImagen: boolean;
  frecuenciaMinutos: number;
  notasTerminos: string;
  estado: EstadoFuente;
  esEjemplo: boolean;
  recomendacion: Recomendacion | null;
  terminosVerificadosEn: string | null;
  robots: 'sin_comprobar' | 'permitido' | 'bloqueado' | 'error';
  robotsComprobadoEn: string | null;
  ultimaLecturaEn: string | null;
  actualizadoEn: string;
}

export interface Regla {
  id: string;
  tipo: 'palabra' | 'fuente' | 'exclusion';
  valor: string;
  categoria: string | null;
  etiqueta: string | null;
  peso: number;
  activa: boolean;
}

export interface ResultadoPrueba {
  fuente: { id: string; nombre: string; estado: EstadoFuente };
  resultado: 'correcta' | 'sin_cambios' | 'error' | 'bloqueada_robots';
  robots: Fuente['robots'];
  formato: string | null;
  leidos: number;
  llamadas: number;
  error: string | null;
  aceptados: { id: string; titulo: string; resumen: string | null; enlace: string; fechaPublicacion: string; categorias: string[]; etiquetas: string[]; imagen: string | null }[];
  rechazados: { titulo: string; motivo: string }[];
}

export interface Lectura {
  id: string;
  fuente_id: string;
  modo: 'ciclo' | 'manual' | 'prueba';
  inicio: string;
  fin: string;
  resultado: string;
  leidos: number;
  aceptados: number;
  rechazados: number;
  llamadas: number;
  error_sanitizado: string | null;
}

export interface EjecucionServicio {
  id: string;
  servicio_id: string;
  inicio: string;
  fin: string | null;
  resultado: string | null;
  llamadas: number;
  escritura: number;
  error_sanitizado: string | null;
}

export interface Incidencia {
  id: string;
  servicio_id: string | null;
  severidad: string;
  estado: string;
  descripcion: string;
  fecha: string;
}

export interface EventoAuditoria {
  id: string;
  actor_id: string | null;
  tipo: string;
  objeto_id: string | null;
  fecha: string;
  detalles_sanitizados: Record<string, unknown> | null;
}

export interface ResumenRecopilacion {
  resultado: 'completada' | 'omitida';
  motivo?: string;
  fuentes: { id: string; resultado: string; aceptados: number; rechazados: number; error?: string }[];
  llamadas: number;
  escrituras: number;
}

export interface VistaPrevia {
  totales: { recopiladas: number; duplicadas: number; excluidas: number; publicadas: number };
  esFixture: boolean;
  segmentos: { segmento: string; noticias: number; versionDatos: string }[];
  portada: { id: string; titulo: string; enlace: string; fuente: { nombre: string }; fechaPublicacion: string; categorias: string[]; etiquetas: string[] }[];
}

export const categoriasNoticias = ['cuba', 'migracion', 'deportes', 'internacional', 'economia', 'tecnologia', 'cultura', 'farandula', 'ciencia', 'salud', 'general'] as const;

/** Resumen de «Publicar noticias ahora» (recopilar + vista previa + publicar). */
export interface ResumenPublicacion {
  recopilacion: ResumenRecopilacion | null;
  vistaPrevia: VistaPrevia | null;
  publicacion: { escrituras: number; omitidosPorPresupuesto: number } | null;
}
