import { esquemaEfemeride, esquemaInstantaneaEfemerides, type Efemeride } from '@maninhood/contratos';
import { ErrorRed } from '../red.js';
import { plano, recortar, textoPlano } from '../noticias/texto.js';
import { fechaCuba, sumarDias } from './cuba.js';
import { ErrorDatos, type Colector, type ContextoColector, type SalidaInstantanea } from './tipos.js';

/**
 * Colector de /v1/efemerides: Wikipedia REST «onthisday» en español, contrastada
 * con la edición inglesa (un acontecimiento solo vale si comparte año y entidad
 * de Wikidata con el feed inglés). Contenido CC BY-SA 4.0: cada elemento lleva
 * el enlace a su artículo y los metadatos el crédito. Cobertura: el día de hoy
 * (hora de Cuba) y los dos siguientes; el resto de días conserva lo recopilado
 * en años anteriores (desactualizado si pasan 30 días).
 */

const DIAS_POR_PASADA = 3;
/** La respuesta diaria de Wikipedia pesa cientos de KB: se admite hasta 1 MiB. */
const MAX_BYTES = 1_048_576;
/** Días que se descargan por pasada: repartir la CPU (10 ms por invocación en Free) entre ejecuciones. */
const MAX_DIAS_POR_PASADA = 1;
export const MAX_POR_DIA = 12;
export const MINIMO_VERIFICADOS = 3;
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

/** Lectura defensiva sin esquemas (la respuesta es grande y la CPU del plan Free corta): solo se conserva lo que se usa. */
function eventos(bruto: unknown): Evento[] {
  const lista = objeto(bruto)?.['events'];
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

const MAX_DETALLE = 480;
/** Por debajo de esta longitud, un acontecimiento agradece que se explique el concepto aunque el artículo no lo cite. */
const DESCRIPCION_BREVE = 60;

/** Texto de Wikipedia sin restos de sus plantillas: caracteres invisibles, espacio antes de la coma, puntos dobles. */
const pulir = (t: string) => textoPlano(t).replace(/\u200b|\u200c|\u200d|\ufeff/g, '').replace(/ +,\s*/g, ', ').replace(/([^.])\.\.$/, '$1.');

/** Frases completas del comienzo del artículo; si ni la primera cabe, se recorta por palabra. */
export function detalleDe(extracto: string): string {
  const texto = pulir(extracto);
  if (texto.length <= MAX_DETALLE) return texto;
  const corte = texto.slice(0, MAX_DETALLE);
  const fin = corte.lastIndexOf('. ');
  return fin > MAX_DETALLE * 0.35 ? corte.slice(0, fin + 1) : recortar(texto, MAX_DETALLE);
}

/** Un artículo que cita el año habla del acontecimiento; el que no lo cita solo describe un lugar, una persona o un concepto. */
const citaAnio = (p: Pagina, anio: number) => p.extracto?.includes(String(anio)) ?? false;

const conMayuscula = (t: string) => t.charAt(0).toLocaleUpperCase('es') + t.slice(1);

/**
 * Función pura: feeds es + en (no confiables) → acontecimientos verificados de un
 * día. Un acontecimiento exige año pasado, texto, una página de es.wikipedia.org y
 * confirmación (mismo año y entidad) en la edición inglesa.
 */
export function construirDia(es: unknown, en: unknown, anioActual: number): Efemeride[] {
  const confirmados = new Set<string>();
  for (const e of eventos(en)) for (const p of e.pages) if (p.wikibase_item) confirmados.add(`${e.year}|${p.wikibase_item}`);

  const validos = eventos(es).filter((e) => e.year < anioActual && e.pages.some((p) => p.wikibase_item && confirmados.has(`${e.year}|${p.wikibase_item}`)));
  const ordenados = validos.map((e, i) => ({ e, i, puntos: puntuacion(e.text) })).sort((a, b) => b.puntos - a.puntos || a.i - b.i);

  const resultado: Efemeride[] = [];
  for (const { e } of ordenados) {
    // Prefiere el artículo del acontecimiento a uno genérico: primero los que citan el año y no son un lugar; luego, el título más largo presente en el texto.
    const textoComparable = plano(e.text);
    const puntos = (p: Pagina) => (p.lugar ? 0 : 200) + (citaAnio(p, e.year) ? 400 : 0) + (p.title && textoComparable.includes(plano(p.title)) ? 100 + Math.min(p.title.length, 90) : 0);
    const pagina = e.pages
      .filter((p) => p.pagina?.startsWith(PREFIJO_ENLACE))
      .map((p) => ({ p, puntos: puntos(p) }))
      .sort((a, b) => b.puntos - a.puntos)[0]?.p;
    const enlace = pagina?.pagina;
    const descripcion = conMayuscula(recortar(pulir(e.text), 650));
    const esContexto = pagina?.extracto !== undefined && !citaAnio(pagina, e.year);
    const detalle = pagina?.extracto && (!esContexto || (!pagina.lugar && descripcion.length < DESCRIPCION_BREVE)) ? detalleDe(pagina.extracto) : '';
    // «Béisbol» o «Egipto» no dicen qué pasó: en ese caso titula el propio acontecimiento.
    const titulo = esContexto ? recortar(descripcion, 110) : recortar(textoPlano(pagina?.title ?? descripcion), 200);
    if (!enlace?.startsWith(PREFIJO_ENLACE) || !descripcion) continue;
    const candidato = esquemaEfemeride.safeParse({ anio: e.year, titulo, descripcion, ...(detalle && { detalle }), categoria: categoriaDe(e.text), enlace });
    if (candidato.success) resultado.push(candidato.data);
    if (resultado.length === MAX_POR_DIA) break;
  }
  if (resultado.length < MINIMO_VERIFICADOS) throw new ErrorDatos(`Solo ${resultado.length} efemérides verificables (mínimo ${MINIMO_VERIFICADOS}).`);
  return resultado;
}

const dos = (n: number) => String(n).padStart(2, '0');

async function recopilar(contexto: ContextoColector): Promise<SalidaInstantanea[]> {
  const es = contexto.fuentes.find((f) => f.rol === 'principal');
  const en = contexto.fuentes.find((f) => f.rol === 'cotejo');
  if (!es || !en) throw new ErrorDatos('Faltan la fuente en español o la de cotejo en inglés.');
  const hoy = fechaCuba(contexto.ahora);
  const salidas: SalidaInstantanea[] = [];
  let errores = 0;
  let descargados = 0;
  let ultimoError: unknown;
  for (let d = 0; d < DIAS_POR_PASADA; d++) {
    if (descargados >= MAX_DIAS_POR_PASADA) break;
    const fecha = sumarDias(hoy, d);
    const [mes, dia] = [Number(fecha.slice(5, 7)), Number(fecha.slice(8, 10))];
    const leerDia = async (fuente: typeof es, idioma: string, condicional: boolean) => {
      const destino = new URL(fuente.url);
      destino.pathname = `${destino.pathname.replace(/\/+$/, '')}/${dos(mes)}/${dos(dia)}`;
      const lectura = await contexto.leer(fuente, destino, { clave: `${idioma}-${dos(mes)}-${dos(dia)}`, tipos: ['application/json'], maximoBytes: MAX_BYTES, cabeceras: { Accept: 'application/json' }, minimoMinutos: 1200, condicional, sinValidadores: true });
      if (lectura.estado === 'sin_cambios') return null;
      try {
        return JSON.parse(lectura.texto) as unknown;
      } catch {
        throw new ErrorDatos('JSON de Wikipedia no válido.');
      }
    };
    try {
      let textoEs = await leerDia(es, 'es', true);
      let textoEn = await leerDia(en, 'en', true);
      // Ambas vigentes o sin cambios: el día sigue al día. Si solo una cambió, la otra se pide completa para contrastar.
      if (textoEs === null && textoEn === null) continue;
      descargados++;
      textoEs ??= await leerDia(es, 'es', false);
      textoEn ??= await leerDia(en, 'en', false);
      const datos = construirDia(textoEs, textoEn, Number(hoy.slice(0, 4)));
      salidas.push({ segmento: `${dos(mes)}-${dos(dia)}`, datos, fechaActualizacion: contexto.ahora.toISOString(), fuentesUsadas: [es.id, en.id] });
    } catch (error) {
      if (!(error instanceof ErrorDatos || error instanceof ErrorRed || (error instanceof Error && error.name === 'ErrorRobots'))) throw error;
      // Lo rechazado no debe quedar como «sin cambios» en la próxima vuelta.
      contexto.descartarLectura(es, `es-${dos(mes)}-${dos(dia)}`);
      contexto.descartarLectura(en, `en-${dos(mes)}-${dos(dia)}`);
      errores++;
      ultimoError = error;
      contexto.avisar(`Efemérides del ${dos(dia)}/${dos(mes)}: ${error.message}. Se conserva lo anterior.`);
    }
  }
  // Si ningún día llegó a publicarse y hubo fallos, la ejecución falla (incidencia) en vez de parecer «sin cambios».
  if (salidas.length === 0 && errores > 0) throw ultimoError;
  return salidas;
}

export const colectorEfemerides: Colector = {
  servicio: 'efemerides',
  // Cada pasada baja como mucho un día; una lectura vigente (20 h) no repite petición, así que son ~3 días/jornada.
  actualizacionMinutos: 120,
  vigenciaSegundos: 30 * 86_400,
  antiguedadMaximaSegundos: 400 * 86_400,
  respaldo: false,
  esquemaInstantanea: esquemaInstantaneaEfemerides,
  recopilar,
};
