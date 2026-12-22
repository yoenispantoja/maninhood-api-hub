import { esquemaEfemeride, esquemaInstantaneaEfemerides, type Efemeride } from '@maninhood/contratos';
import { ErrorRed } from '../red.js';
import { plano, recortar, textoPlano } from '../noticias/texto.js';
import { fechaCuba, sumarDias } from './cuba.js';
import { ErrorDatos, type Colector, type ContextoColector, type SalidaInstantanea } from './tipos.js';

/**
 * Colector de /v1/efemerides y reglas del calendario anual (Wikipedia REST
 * «onthisday» en español, CC BY-SA 4.0: cada elemento de Wikipedia lleva el
 * enlace a su artículo y los metadatos el crédito).
 *
 * El colector diario solo refresca las `destacadas` (la selección de la portada,
 * ya curada por los editores: 1 llamada de ~90 KB). El resto de listas viene del
 * calendario anual (scripts/efemerides/construir-anio.ts): necesitan contraste
 * con la edición inglesa, que son varios MB por día y no caben en la CPU del
 * plan Free. Cobertura diaria: hoy (hora de Cuba) y los dos siguientes.
 */

const DIAS_POR_PASADA = 3;
const MAX_BYTES = 1_048_576;
/** Días que se descargan por pasada: repartir la CPU (10 ms por invocación en Free) entre ejecuciones. */
const MAX_DIAS_POR_PASADA = 1;
export const MAX_DESTACADAS = 10;
const DESTACADAS_DE_RESERVA = 5;
export const MAX_ACONTECIMIENTOS = 10;
export const MAX_PERSONAS = 10;
export const MINIMO_VERIFICADOS = 3;
/** Los hechos de Cuba que se añaden desde Wikipedia empiezan donde termina la base propia. */
const PRIMER_ANIO_RECIENTE = 2021;
const MAX_LINEA = 300;
const PREFIJO_ENLACE = 'https://es.wikipedia.org/wiki/';

interface Pagina {
  title?: string;
  wikibase_item?: string;
  pagina?: string;
  /** Primeras frases del artículo, sin limpiar. */
  extracto?: string;
  /** El artículo trata de un lugar (tiene coordenadas). */
  lugar?: boolean;
}
interface Evento {
  text: string;
  year: number;
  pages: Pagina[];
}

const cadena = (v: unknown, maximo: number) => (typeof v === 'string' && v.length <= maximo ? v : undefined);
const objeto = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

export type ListaWikipedia = 'selected' | 'events' | 'births' | 'deaths';

/**
 * Lectura defensiva sin esquemas (la respuesta es grande y la CPU del plan Free
 * corta): solo se conserva lo que se usa. Una lista ausente está vacía, pero una
 * respuesta sin ninguna de las pedidas es un formato inesperado.
 */
function leerListas<T extends ListaWikipedia>(bruto: unknown, nombres: readonly T[]): Record<T, Evento[]> {
  const raiz = objeto(bruto);
  if (!raiz || !nombres.some((n) => Array.isArray(raiz[n]))) throw new ErrorDatos('Respuesta de Wikipedia con formato inesperado.');
  return Object.fromEntries(nombres.map((n) => [n, eventos(raiz[n] ?? [])])) as Record<T, Evento[]>;
}

function eventos(lista: unknown): Evento[] {
  if (!Array.isArray(lista) || lista.length > 2000) throw new ErrorDatos('Respuesta de Wikipedia con formato inesperado.');
  const resultado: Evento[] = [];
  for (const crudo of lista) {
    const e = objeto(crudo);
    const text = cadena(e?.['text'], 5000);
    const year = e?.['year'];
    if (!e || !text || typeof year !== 'number' || !Number.isInteger(year) || !Array.isArray(e['pages'])) continue;
    const pages: Pagina[] = [];
    for (const p of e['pages'].slice(0, 20)) {
      const o = objeto(p);
      if (!o) continue;
      // La API da el título del artículo con guiones bajos (Andréi_Kárlov): se muestra con espacios.
      const title = cadena(o['title'], 300)?.replaceAll('_', ' ');
      const wikibase_item = cadena(o['wikibase_item'], 30);
      const pagina = cadena(objeto(objeto(o['content_urls'])?.['desktop'])?.['page'], 500);
      const extracto = typeof o['extract'] === 'string' ? o['extract'].slice(0, 1500) : undefined;
      pages.push({ ...(title && { title }), ...(wikibase_item && { wikibase_item }), ...(pagina && { pagina }), ...(extracto && { extracto }), ...(objeto(o['coordinates']) && { lugar: true }) });
    }
    resultado.push({ text, year, pages });
  }
  return resultado;
}

const CLAVES = {
  deporte: ['futbol', 'beisbol', 'baloncesto', 'olimpic', 'campeonato', 'torneo', 'copa del mundo', 'tenis', 'boxeo', 'ciclis', 'maraton', 'liga de'],
  ciencia: ['cientific', 'descubr', 'astronom', 'satelite', 'sonda', 'telescopio', 'nobel', 'vacuna', 'fisica', 'quimica', 'planeta', 'cometa', 'nasa', 'cohete', 'ordenador', 'computador', 'software', 'medicina'],
  cultura: ['musica', 'album', 'pelicula', 'novela', 'poeta', 'escritor', 'pintor', 'teatro', 'opera', 'concierto', 'libro', 'beatles', 'lennon', 'guitarrista', 'rock', 'cantante', 'cine'],
} as const;
/** Palabras que suben la puntuación del acontecimiento (afinidad con la audiencia, como en Chismecitos). */
const EXTRA = ['musica', 'beisbol', 'futbol', 'lennon', 'beatles', 'album', 'guitarrista', 'rock', 'software', 'computador'];

/** Categoría por palabras clave (sobre texto sin tildes). Orden: deporte, ciencia, cultura; si no, historia. */
export function categoriaDe(texto: string): Efemeride['categoria'] {
  const p = plano(texto);
  for (const categoria of ['deporte', 'ciencia', 'cultura'] as const) if (CLAVES[categoria].some((k) => p.includes(k))) return categoria;
  return 'historia';
}

/** Cuba y La Habana pesan 4; los temas de afinidad, 2. Orden estable. */
export function puntuacion(texto: string): number {
  const p = plano(texto);
  return (p.includes('cuba') || p.includes('haban') ? 4 : 0) + (EXTRA.some((k) => p.includes(k)) ? 2 : 0);
}

/** Texto de Wikipedia sin restos de sus plantillas: caracteres invisibles, notas de imagen, espacio antes de la coma, puntos dobles. */
const pulir = (t: string) =>
  textoPlano(t)
    .replace(/\u200b|\u200c|\u200d|\ufeff/g, '')
    .replace(/ *\((?:en (?:la|el) (?:imagen|fotografía|foto|retrato)|imagen|foto)[^)]*\)/gi, '')
    .replace(/ +,\s*/g, ', ')
    .replace(/([^.])\.\.$/, '$1.');

/** Un artículo que cita el año habla del acontecimiento; el que no lo cita solo describe un lugar, una persona o un concepto. */
const citaAnio = (p: Pagina, anio: number) => p.extracto?.includes(String(anio)) ?? false;

const conMayuscula = (t: string) => t.charAt(0).toLocaleUpperCase('es') + t.slice(1);
const linea = (t: string) => conMayuscula(recortar(t, MAX_LINEA));
const esCubano = (t: string) => /\b[Cc]uban[oa]s?\b|\bCuba\b|La Habana/.test(t);
const enlaceValido = (p: Pagina | undefined) => (p?.pagina?.startsWith(PREFIJO_ENLACE) ? p.pagina : undefined);

/** Artículo principal: el que cita el año y no es un lugar; luego, el título más largo presente en el texto. */
function articulo(e: Evento): Pagina | undefined {
  const comparable = plano(e.text);
  const puntos = (p: Pagina) => (p.lugar ? 0 : 200) + (citaAnio(p, e.year) ? 400 : 0) + (p.title && comparable.includes(plano(p.title)) ? 100 + Math.min(p.title.length, 90) : 0);
  return e.pages
    .filter((p) => enlaceValido(p))
    .map((p) => ({ p, puntos: puntos(p) }))
    .sort((a, b) => b.puntos - a.puntos)[0]?.p;
}

/** Acontecimiento o destacada: el texto de Wikipedia es la línea; titula su artículo principal. */
function hecho(e: Evento, tipo: Efemeride['tipo']): Efemeride | null {
  const descripcion = linea(pulir(e.text));
  // En «Nace…» y «Fallece…» la entidad es la persona, que Wikipedia pone primero.
  const pagina = /^(nace|nacen|nacimiento|fallece|fallecen|fallecimiento|muere)\b/i.test(descripcion) ? e.pages.find((p) => enlaceValido(p)) : articulo(e);
  const enlace = enlaceValido(pagina);
  if (!enlace) return null;
  // «Béisbol» o «Egipto» no dicen qué pasó: en ese caso titula el propio acontecimiento.
  const generico = !pagina?.title || (!citaAnio(pagina, e.year) && !plano(e.text).includes(plano(pagina.title)));
  const titulo = recortar(generico ? descripcion : textoPlano(pagina.title ?? ''), generico ? 110 : 200);
  const candidato = esquemaEfemeride.safeParse({ anio: e.year, tipo, titulo, descripcion, categoria: categoriaDe(e.text), enlace });
  return candidato.success ? candidato.data : null;
}

/** «Joe Cocker, músico británico (n. 1944).» → «Fallece Joe Cocker, músico británico.» */
export function frasePersona(texto: string, tipo: 'nacimientos' | 'fallecimientos'): string {
  const base = pulir(texto)
    .replace(/\s*\((?:[nf]\.[^)]*|\d{1,3})\)/g, '')
    .replace(/[\s.]+$/, '');
  const plural = /^(los|las) /i.test(base);
  const verbo = tipo === 'nacimientos' ? (plural ? 'Nacen' : 'Nace') : plural ? 'Fallecen' : 'Fallece';
  return linea(`${verbo} ${plural ? base.charAt(0).toLowerCase() + base.slice(1) : base}.`);
}

/**
 * Personas de un día: como mucho 10. Primero las cubanas, después las
 * confirmadas en la edición inglesa (mismo año y entidad) y, dentro de cada
 * grupo, las más recientes. La persona es el primer artículo del elemento.
 */
function personas(es: Evento[], en: Evento[], tipo: 'nacimientos' | 'fallecimientos', anioActual: number): Efemeride[] {
  const confirmados = claves(en);
  const resultado: { item: Efemeride; puntos: number }[] = [];
  for (const e of es) {
    const persona = e.pages[0];
    const enlace = enlaceValido(persona);
    if (!persona || !enlace || e.year >= anioActual) continue;
    const titulo = recortar(textoPlano(persona.title ?? e.text.split(',')[0] ?? ''), 200);
    const candidato = esquemaEfemeride.safeParse({ anio: e.year, tipo, titulo, descripcion: frasePersona(e.text, tipo), categoria: categoriaDe(e.text), enlace });
    if (!candidato.success || !titulo) continue;
    const confirmado = persona.wikibase_item !== undefined && confirmados.has(`${e.year}|${persona.wikibase_item}`);
    resultado.push({ item: candidato.data, puntos: (esCubano(e.text) ? 2 : 0) + (confirmado ? 1 : 0) });
  }
  return resultado
    .sort((a, b) => b.puntos - a.puntos || b.item.anio - a.item.anio)
    .slice(0, MAX_PERSONAS)
    .map((r) => r.item);
}

/** Pares año|entidad de Wikidata presentes en una lista. */
function claves(lista: Evento[]): Set<string> {
  const resultado = new Set<string>();
  for (const e of lista) for (const p of e.pages) if (p.wikibase_item) resultado.add(`${e.year}|${p.wikibase_item}`);
  return resultado;
}

const limpios = (lista: (Efemeride | null)[]) => lista.filter((e): e is Efemeride => e !== null);

/** Función pura: lista `selected` (no confiable) → destacadas de un día, en el orden de Wikipedia. */
export function construirDestacadas(es: unknown, anioActual: number): Efemeride[] {
  const { selected } = leerListas(es, ['selected']);
  const resultado = limpios(selected.filter((e) => e.year < anioActual).map((e) => hecho(e, 'destacadas'))).slice(0, MAX_DESTACADAS);
  if (resultado.length < MINIMO_VERIFICADOS) throw new ErrorDatos(`Solo ${resultado.length} efemérides verificables (mínimo ${MINIMO_VERIFICADOS}).`);
  return resultado;
}

/**
 * Función pura: feeds `all` es + en (no confiables) → todas las listas de
 * Wikipedia de un día. Un acontecimiento exige confirmación en la edición inglesa
 * (mismo año y entidad); las destacadas ya vienen curadas y no se contrastan.
 */
export function construirDia(es: unknown, en: unknown, anioActual: number): Efemeride[] {
  const listas = leerListas(es, ['selected', 'events', 'births', 'deaths']);
  const ingles = leerListas(en, ['selected', 'events', 'births', 'deaths']);
  const confirmados = claves([...ingles.events, ...ingles.selected]);
  const acontecimientos = listas.events
    .filter((e) => e.year < anioActual && e.pages.some((p) => p.wikibase_item && confirmados.has(`${e.year}|${p.wikibase_item}`)))
    .map((e, i) => ({ e, i, puntos: puntuacion(e.text) }))
    .sort((a, b) => b.puntos - a.puntos || a.i - b.i)
    .map(({ e }) => e);
  const verificados = limpios(acontecimientos.map((e) => hecho(e, 'acontecimientos'))).slice(0, MAX_ACONTECIMIENTOS);
  let destacadas = limpios(listas.selected.filter((e) => e.year < anioActual).map((e) => hecho(e, 'destacadas'))).slice(0, MAX_DESTACADAS);
  // Algún día no tiene selección de portada: la lista por defecto no puede quedar vacía.
  if (destacadas.length === 0) {
    destacadas = verificados.slice(0, DESTACADAS_DE_RESERVA).map((e) => ({ ...e, tipo: 'destacadas' as const })).sort((a, b) => b.anio - a.anio);
  }
  const resultado = [
    ...destacadas,
    ...verificados,
    ...personas(listas.births, [...ingles.births, ...ingles.selected], 'nacimientos', anioActual),
    ...personas(listas.deaths, [...ingles.deaths, ...ingles.selected], 'fallecimientos', anioActual),
  ];
  if (resultado.length < MINIMO_VERIFICADOS) throw new ErrorDatos(`Solo ${resultado.length} efemérides verificables (mínimo ${MINIMO_VERIFICADOS}).`);
  return resultado;
}

/** Hechos de Cuba posteriores a la base propia: solo lo que Wikipedia publica en destacadas o acontecimientos. */
export function cubaRecientes(es: unknown, anioActual: number): Efemeride[] {
  const { selected, events } = leerListas(es, ['selected', 'events']);
  const vistos = new Set<string>();
  return limpios([...selected, ...events].filter((e) => e.year >= PRIMER_ANIO_RECIENTE && e.year <= anioActual).map((e) => hecho(e, 'cuba'))).filter((e) => {
    // La mención tiene que verse en la línea publicada, no en la parte recortada.
    if (!esCubano(e.descripcion)) return false;
    const clave = `${e.anio}|${e.enlace}`;
    return !vistos.has(clave) && vistos.add(clave);
  });
}

/** Fila de datos/efemerides/cuba.json: un hecho con redacción propia. */
export interface FilaCuba {
  mes: number;
  dia: number;
  anio: number;
  texto: string;
}

/**
 * Hecho de la base propia. Solo lleva enlace si es un nacimiento o fallecimiento
 * que Wikipedia publica ese mismo día, con el mismo año y la misma persona.
 */
export function deBaseCuba(fila: FilaCuba, deWikipedia: Efemeride[]): Efemeride {
  const verbo = /^(Nace|Fallece) /.exec(fila.texto)?.[1];
  const tipoPersona = verbo === 'Nace' ? 'nacimientos' : verbo === 'Fallece' ? 'fallecimientos' : null;
  const texto = plano(fila.texto);
  const enlace = deWikipedia.find((e) => e.tipo === tipoPersona && e.anio === fila.anio && texto.includes(plano(e.titulo)))?.enlace;
  const titulo = recortar(fila.texto.replace(/^(Nace|Fallece) /, '').replace(/\.$/, ''), 200);
  return esquemaEfemeride.parse({ anio: fila.anio, tipo: 'cuba', titulo, descripcion: linea(fila.texto), categoria: categoriaDe(fila.texto), ...(enlace && { enlace }) });
}

const dos = (n: number) => String(n).padStart(2, '0');

async function recopilar(contexto: ContextoColector): Promise<SalidaInstantanea[]> {
  const es = contexto.fuentes.find((f) => f.rol === 'principal');
  if (!es) throw new ErrorDatos('Falta la fuente en español.');
  const hoy = fechaCuba(contexto.ahora);
  const salidas: SalidaInstantanea[] = [];
  let errores = 0;
  let descargados = 0;
  let ultimoError: unknown;
  for (let d = 0; d < DIAS_POR_PASADA; d++) {
    if (descargados >= MAX_DIAS_POR_PASADA) break;
    const fecha = sumarDias(hoy, d);
    const [mes, dia] = [dos(Number(fecha.slice(5, 7))), dos(Number(fecha.slice(8, 10)))];
    const clave = `es-destacadas-${mes}-${dia}`;
    try {
      const destino = new URL(es.url);
      destino.pathname = `${destino.pathname.replace(/\/+$/, '')}/${mes}/${dia}`;
      const lectura = await contexto.leer(es, destino, { clave, tipos: ['application/json'], maximoBytes: MAX_BYTES, cabeceras: { Accept: 'application/json' }, minimoMinutos: 1200, condicional: true, sinValidadores: true });
      // Vigente o sin cambios: el día sigue al día.
      if (lectura.estado === 'sin_cambios') continue;
      descargados++;
      let cuerpo: unknown;
      try {
        cuerpo = JSON.parse(lectura.texto);
      } catch {
        throw new ErrorDatos('JSON de Wikipedia no válido.');
      }
      const datos = construirDestacadas(cuerpo, Number(hoy.slice(0, 4)));
      salidas.push({ segmento: `${mes}-${dia}`, datos, fechaActualizacion: contexto.ahora.toISOString(), fuentesUsadas: [es.id] });
    } catch (error) {
      if (!(error instanceof ErrorDatos || error instanceof ErrorRed || (error instanceof Error && error.name === 'ErrorRobots'))) throw error;
      // Lo rechazado no debe quedar como «sin cambios» en la próxima vuelta.
      contexto.descartarLectura(es, clave);
      errores++;
      ultimoError = error;
      contexto.avisar(`Efemérides del ${dia}/${mes}: ${error.message}. Se conserva lo anterior.`);
    }
  }
  // Si ningún día llegó a publicarse y hubo fallos, la ejecución falla (incidencia) en vez de parecer «sin cambios».
  if (salidas.length === 0 && errores > 0) throw ultimoError;
  return salidas;
}

export const colectorEfemerides: Colector = {
  servicio: 'efemerides',
  // Cada pasada baja como mucho un día; una lectura vigente (20 h) no repite petición, así que son 3 llamadas por jornada.
  actualizacionMinutos: 120,
  vigenciaSegundos: 30 * 86_400,
  antiguedadMaximaSegundos: 400 * 86_400,
  respaldo: false,
  esquemaInstantanea: esquemaInstantaneaEfemerides,
  recopilar,
};
