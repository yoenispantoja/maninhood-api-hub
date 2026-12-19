import { z } from 'zod';

/**
 * Ficha de servicio: fuente única de verdad de cada servicio del catálogo
 * (documentacion/guias/motor-de-servicios.md). Vive en D1 (`fichas_servicio`);
 * la API pública, el catálogo del portal y el OpenAPI se derivan de ella.
 */

export const ciclosServicio = ['borrador', 'en_pruebas', 'publicado', 'pausado'] as const;
export type CicloServicio = (typeof ciclosServicio)[number];

/**
 * Transiciones admitidas. Publicar solo desde «en pruebas» o reanudar desde
 * «pausado»: nunca se salta la fase de pruebas al crear un servicio.
 */
export const transicionesCiclo: Record<CicloServicio, readonly CicloServicio[]> = {
  borrador: ['en_pruebas'],
  en_pruebas: ['borrador', 'publicado'],
  publicado: ['pausado'],
  pausado: ['publicado', 'en_pruebas'],
};

export const origenesServicio = ['catalogo', 'calculo', 'externa', 'recopilacion'] as const;
export const visibilidadesServicio = ['oculto', 'proximamente', 'visible'] as const;
export const dominiosServicio = ['Utilidades', 'Calendario', 'Economía', 'Actualidad', 'Clima', 'Entretenimiento', 'Cultura'] as const;
export const estadosFuente = ['pendiente', 'aprobado', 'rechazado'] as const;

const urlHttps = z.url({ protocol: /^https$/ }).max(300);

/** Ficha de la fuente de datos (03-CATALOGO, «Registro obligatorio de cada proveedor»). */
export const esquemaFichaFuente = z.object({
  nombre: z.string().trim().min(1).max(120),
  licencia: z.string().trim().min(1).max(200),
  urlTerminos: urlHttps.nullable(),
  atribucion: z.string().trim().max(300),
  estado: z.enum(estadosFuente),
  notas: z.string().trim().max(1000),
});
export type FichaFuente = z.infer<typeof esquemaFichaFuente>;

export const esquemaFrescura = z.object({
  /** Cada cuánto se recopila (null: catálogo o cálculo local, sin recolección). */
  actualizacionMinutos: z.int().min(15).max(10_080).nullable(),
  vigenciaHoras: z.int().min(1).max(17_520),
  antiguedadMaximaHoras: z.int().min(1).max(35_040),
});

export const patronIdServicio = /^[a-z][a-z0-9-]{1,39}$/;
const parametro = z.string().regex(/^[a-zA-Z][a-zA-Z0-9]{0,29}$/);

/** Campos editables desde la administración (el ciclo se cambia con su propia operación). */
export const esquemaDatosFicha = z
  .object({
    nombre: z.string().trim().min(1).max(80),
    dominio: z.enum(dominiosServicio),
    descripcion: z.string().trim().min(1).max(500),
    /** Identificador del contrato Zod en paquetes/contratos (ver `contratosServicio`). */
    contrato: z.string().regex(patronIdServicio),
    /** Filtros públicos habilitados; subconjunto de los que admite el contrato. */
    filtros: z.array(parametro).max(12),
    origen: z.enum(origenesServicio),
    fuente: esquemaFichaFuente,
    frescura: esquemaFrescura,
    visibilidad: z.enum(visibilidadesServicio),
    widget: z.boolean(),
    /** Solo datos de ejemplo/fixture: el portal lo muestra como «solo datos de prueba». */
    datosDePrueba: z.boolean(),
    unidades: z.int().min(1).max(5),
  })
  .refine((f) => f.frescura.antiguedadMaximaHoras >= f.frescura.vigenciaHoras, {
    message: 'La antigüedad máxima no puede ser menor que la vigencia.',
    path: ['frescura', 'antiguedadMaximaHoras'],
  });
export type DatosFicha = z.infer<typeof esquemaDatosFicha>;

export const esquemaFichaServicio = z.object({
  id: z.string().regex(patronIdServicio),
  ciclo: z.enum(ciclosServicio),
  actualizadoEn: z.iso.datetime(),
  ...esquemaDatosFicha.shape,
});
export type FichaServicio = z.infer<typeof esquemaFichaServicio>;

/**
 * Comprueba si una transición es válida y si la ficha cumple las condiciones
 * para publicarse. Devuelve el motivo del rechazo o null.
 */
export function motivoRechazoTransicion(
  ficha: Pick<FichaServicio, 'ciclo' | 'origen' | 'fuente' | 'datosDePrueba'>,
  destino: CicloServicio,
  contexto: { contratoRegistrado: boolean; fuentesAprobadas: number },
): string | null {
  if (!transicionesCiclo[ficha.ciclo].includes(destino)) return `No se puede pasar de «${ficha.ciclo}» a «${destino}».`;
  if (destino === 'borrador') return null;
  if (!contexto.contratoRegistrado) return 'El contrato de la ficha no está implementado todavía.';
  if (destino !== 'publicado') return null;
  if (ficha.fuente.estado === 'rechazado') return 'La fuente está rechazada: el servicio no puede publicarse.';
  // Gratis no equivale a redistribuible: sin fuente aprobada solo se publican datos de prueba.
  if (ficha.origen === 'externa' && ficha.fuente.estado !== 'aprobado' && !ficha.datosDePrueba) {
    return 'Fuente externa sin aprobar: solo puede publicarse marcada como datos de prueba.';
  }
  if (ficha.origen === 'recopilacion' && contexto.fuentesAprobadas === 0 && !ficha.datosDePrueba) {
    return 'No hay ninguna fuente aprobada en el registro de fuentes.';
  }
  return null;
}

/** Entrada del catálogo público (`GET /catalogo`), sin datos internos de la ficha. */
export const esquemaEntradaCatalogo = z.object({
  id: z.string(),
  contrato: z.string(),
  nombre: z.string(),
  dominio: z.enum(dominiosServicio),
  descripcion: z.string(),
  filtros: z.array(z.string()),
  widget: z.boolean(),
  estado: z.enum(['disponible', 'datos-de-prueba', 'proximamente']),
});
export type EntradaCatalogo = z.infer<typeof esquemaEntradaCatalogo>;

/** Manifiesto del catálogo en KV (`catalogo:1:publico`): lo único que leen /catalogo y /openapi.json. */
export const esquemaManifiestoCatalogo = z.object({
  version: z.literal(1),
  generadoEn: z.iso.datetime(),
  servicios: z.array(esquemaEntradaCatalogo),
});
export type ManifiestoCatalogo = z.infer<typeof esquemaManifiestoCatalogo>;

export const CLAVE_MANIFIESTO = 'catalogo:1:publico';

export function entradaCatalogo(f: FichaServicio): EntradaCatalogo | null {
  if (f.visibilidad === 'oculto') return null;
  const publicado = f.ciclo === 'publicado';
  if (!publicado && f.visibilidad !== 'proximamente') return null;
  return {
    id: f.id,
    contrato: f.contrato,
    nombre: f.nombre,
    dominio: f.dominio,
    descripcion: f.descripcion,
    filtros: publicado ? f.filtros : [],
    widget: publicado && f.widget,
    estado: !publicado ? 'proximamente' : f.datosDePrueba ? 'datos-de-prueba' : 'disponible',
  };
}
