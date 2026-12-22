import { ESTADISTICAS_BEISBOL, tipos, type TipoWidget } from '../../../../widgets/src/nucleo/tipos';
import type { EntradaCatalogo } from '../catalogo';
import { CIUDADES_TIEMPO } from './ciudades-tiempo';
import type { NombreIcono } from './icono';

/**
 * Lógica pura de la galería: qué se muestra de cada widget, qué opciones ofrece, cómo se
 * guarda el filtro en la URL y qué código se copia. Rutas, nombres de parámetros y valores
 * por defecto salen del propio widget (tipos.ts), así el código nunca se desvía de él.
 */

export interface Opcion {
  /** Atributo HTML del widget. */
  nombre: string;
  etiqueta: string;
  /** Sin lista se escribe a mano (se valida con la expresión del widget). */
  valores?: [valor: string, texto: string][];
}

export interface WidgetGaleria {
  /** Identificador en la galería y en la URL; coincide con `tipo` salvo en las variantes. */
  id: string;
  tipo: TipoWidget;
  titulo: string;
  icono: NombreIcono;
  resumen: string;
  /** Atributos con los que el portal lo muestra: pequeños y útiles. Iguales en toda la página para compartir petición. */
  atributos: Record<string, string>;
  opciones: Opcion[];
}

const lista = (...valores: (string | [string, string])[]): [string, string][] => valores.map((v) => (typeof v === 'string' ? [v, v] : v));
const cantidades = lista('3', '5', '8', '10');

const PAISES = lista(
  ['CU', 'Cuba'], ['ES', 'España'], ['US', 'Estados Unidos'], ['UY', 'Uruguay'], ['MX', 'México'], ['AR', 'Argentina'], ['CO', 'Colombia'],
  ['VE', 'Venezuela'], ['DO', 'República Dominicana'], ['PA', 'Panamá'], ['CL', 'Chile'], ['PE', 'Perú'],
);

/** Varias tarjetas del mismo tipo: cada una fija su categoría, así nunca se combina con una estadística ajena. */
function beisbol(id: string, titulo: string, resumen: string, categoria: keyof typeof ESTADISTICAS_BEISBOL, estadistica: string): Definicion {
  return {
    ...(id !== 'beisbol-cubano' && { id }),
    tipo: 'beisbol-cubano', titulo, icono: 'beisbol', resumen: `${resumen} Totales de la temporada, con postemporada.`,
    atributos: { categoria, estadistica },
    opciones: [
      { nombre: 'estadistica', etiqueta: 'Estadística', valores: Object.entries(ESTADISTICAS_BEISBOL[categoria]) },
      { nombre: 'cantidad', etiqueta: 'Líderes', valores: [['', '5'], ...cantidades.filter(([v]) => v !== '5')] },
    ],
  };
}

type Definicion = Omit<WidgetGaleria, 'id'> & { id?: string };

const DEFINICIONES: Definicion[] = [
  {
    tipo: 'divisas', titulo: 'Tipos de cambio', icono: 'divisas', resumen: 'Tasas en CUP: oficiales del Banco Central e informales.',
    atributos: { base: 'USD' },
    opciones: [
      { nombre: 'base', etiqueta: 'Moneda', valores: lista(['USD', 'Dólar (USD)'], ['EUR', 'Euro (EUR)'], ['MLC', 'MLC'], ['CAD', 'Dólar canadiense'], ['GBP', 'Libra'], ['MXN', 'Peso mexicano'], ['', 'Todas']) },
      { nombre: 'mercado', etiqueta: 'Mercado', valores: lista(['', 'Ambos'], ['oficial-cuba', 'Oficial'], ['informal-cuba', 'Informal']) },
    ],
  },
  { tipo: 'apagones', titulo: 'Apagones en Cuba', icono: 'rayo', resumen: 'Parte nacional del sistema eléctrico: déficit, demanda y red.', atributos: {}, opciones: [] },
  {
    tipo: 'tiempo', titulo: 'El tiempo', icono: 'nube', resumen: 'Pronóstico de 24 o 48 horas en Cuba y la diáspora.',
    atributos: { 'ciudad-id': 'la-habana-cu' },
    opciones: [
      { nombre: 'ciudad-id', etiqueta: 'Ciudad', valores: CIUDADES_TIEMPO },
      { nombre: 'dias', etiqueta: 'Días', valores: lista(['', '2 días'], ['1', '1 día']) },
      { nombre: 'unidades', etiqueta: 'Unidades', valores: lista(['', 'Métricas (°C)'], ['imperiales', 'Imperiales (°F)']) },
    ],
  },
  {
    tipo: 'noticias', titulo: 'Últimas noticias', icono: 'periodico', resumen: 'Titulares de medios aprobados, con su fuente y enlace.',
    atributos: {},
    opciones: [
      { nombre: 'categoria', etiqueta: 'Sección', valores: lista(['', 'Portada'], ['cuba', 'Cuba'], ['migracion', 'Migración'], ['deportes', 'Deportes'], ['internacional', 'Internacional'], ['economia', 'Economía'], ['tecnologia', 'Tecnología'], ['cultura', 'Cultura']) },
      { nombre: 'cantidad', etiqueta: 'Titulares', valores: [['', '5'], ...cantidades.filter(([v]) => v !== '5')] },
    ],
  },
  {
    tipo: 'efemerides', titulo: 'Efemérides', icono: 'calendario', resumen: 'Qué pasó un día como hoy, en una línea.',
    atributos: { cantidad: '5' },
    opciones: [
      { nombre: 'tipo-efemeride', etiqueta: 'Lista', valores: lista(['', 'Destacadas'], ['cuba', 'Cuba'], ['acontecimientos', 'Acontecimientos'], ['nacimientos', 'Nacimientos'], ['fallecimientos', 'Fallecimientos']) },
      { nombre: 'cantidad', etiqueta: 'Cantidad', valores: cantidades },
    ],
  },
  {
    tipo: 'hora', titulo: 'Hora mundial', icono: 'reloj', resumen: 'Reloj en vivo de las zonas que elijas.',
    atributos: { zonas: 'America/Havana,Europe/Madrid' },
    opciones: [
      {
        nombre: 'zonas', etiqueta: 'Zonas',
        valores: lista(
          ['America/Havana,Europe/Madrid', 'La Habana y Madrid'],
          ['America/Havana,America/New_York,Europe/Madrid', 'La Habana, Miami y Madrid'],
          ['America/Havana,America/Montevideo,America/Mexico_City', 'La Habana, Montevideo y México'],
        ),
      },
    ],
  },
  {
    tipo: 'horoscopo', titulo: 'Horóscopo del día', icono: 'estrella', resumen: 'Texto diario por signo, solo como entretenimiento.',
    atributos: {},
    opciones: [
      {
        nombre: 'signo', etiqueta: 'Signo',
        valores: lista(['', 'De temporada'], ['aries', 'Aries'], ['tauro', 'Tauro'], ['geminis', 'Géminis'], ['cancer', 'Cáncer'], ['leo', 'Leo'], ['virgo', 'Virgo'], ['libra', 'Libra'], ['escorpio', 'Escorpio'], ['sagitario', 'Sagitario'], ['capricornio', 'Capricornio'], ['acuario', 'Acuario'], ['piscis', 'Piscis']),
      },
    ],
  },
  { tipo: 'paises', titulo: 'Ficha de país', icono: 'globo', resumen: 'Capital, población, moneda, idiomas y prefijo.', atributos: {}, opciones: [{ nombre: 'codigo', etiqueta: 'País', valores: PAISES }] },
  {
    tipo: 'ciudades', titulo: 'Principales ciudades', icono: 'edificio', resumen: 'Las ciudades más pobladas de un país.',
    atributos: {},
    opciones: [
      { nombre: 'pais', etiqueta: 'País', valores: PAISES },
      { nombre: 'cantidad', etiqueta: 'Cantidad', valores: [['', '5'], ...cantidades.filter(([v]) => v !== '5')] },
    ],
  },
  {
    tipo: 'codigos-postales', titulo: 'Código postal', icono: 'marcador', resumen: 'Lugar y región de un código postal.',
    atributos: {},
    opciones: [
      { nombre: 'pais', etiqueta: 'País', valores: PAISES.filter(([v]) => tipos['codigos-postales'].filtros['pais']?.test(v)) },
      { nombre: 'codigo', etiqueta: 'Código o su comienzo' },
    ],
  },
  // Los deportivos solo aparecen cuando el catálogo vivo los marque como publicados (fichasPublicadas).
  {
    tipo: 'marcadores', titulo: 'Marcadores', icono: 'trofeo', resumen: 'Partidos y resultados, con los que se juegan ahora.',
    atributos: {},
    opciones: [
      { nombre: 'deporte', etiqueta: 'Deporte', valores: lista(['', 'Todos'], ['futbol', 'Fútbol'], ['baloncesto', 'Baloncesto'], ['beisbol', 'Béisbol'], ['futbol-americano', 'Fútbol americano']) },
      { nombre: 'estado', etiqueta: 'Estado', valores: lista(['', 'Actuales'], ['en_juego', 'En juego'], ['final', 'Finalizados'], ['programado', 'Programados']) },
      { nombre: 'cantidad', etiqueta: 'Partidos', valores: [['', '8'], ...cantidades.filter(([v]) => v !== '8')] },
    ],
  },
  beisbol('beisbol-cubano', 'Líderes SNB65: average', 'Los mejores promedios de bateo de la 65 Serie Nacional.', 'bateo', 'ave'),
  beisbol('beisbol-jonrones', 'Líderes SNB65: jonrones', 'Los jonroneros de la 65 Serie Nacional.', 'bateo', 'hr'),
  beisbol('beisbol-impulsadas', 'Líderes SNB65: impulsadas', 'Quién impulsó más carreras en la 65 Serie Nacional.', 'bateo', 'bi'),
  beisbol('beisbol-efectividad', 'Líderes SNB65: efectividad', 'Lanzadores con menor promedio de carreras limpias.', 'pitcheo', 'pcl'),
  beisbol('beisbol-ponches', 'Líderes SNB65: ponches', 'Los lanzadores que más poncharon.', 'pitcheo', 'so'),
  beisbol('beisbol-fildeo', 'Líderes SNB65: asistencias', 'Fildeo: líderes en asistencias.', 'fildeo', 'a'),
  {
    tipo: 'noticias-deportes', titulo: 'Noticias deportivas', icono: 'periodico', resumen: 'Titulares por deporte, con su fuente y enlace.',
    atributos: {},
    opciones: [
      { nombre: 'deporte', etiqueta: 'Deporte', valores: lista(['', 'Todos'], ['beisbol', 'Béisbol'], ['futbol', 'Fútbol'], ['baloncesto', 'Baloncesto'], ['boxeo', 'Boxeo'], ['tenis', 'Tenis'], ['atletismo', 'Atletismo']) },
      { nombre: 'cantidad', etiqueta: 'Titulares', valores: [['', '5'], ...cantidades.filter(([v]) => v !== '5')] },
    ],
  },
];

export const WIDGETS: WidgetGaleria[] = DEFINICIONES.map((w) => ({ ...w, id: w.id ?? w.tipo }));

/** Los enlaces antiguos (`widget=<tipo>`) siguen valiendo: la tarjeta principal usa el tipo como identificador. */
export const widgetDe = (id: string): WidgetGaleria | undefined => WIDGETS.find((w) => w.id === id);

export interface Ficha extends WidgetGaleria {
  categorias: string[];
}

/** Widgets cuyo contenido es sobre Cuba: categoría transversal a las del catálogo. */
const DE_CUBA: TipoWidget[] = ['apagones', 'divisas', 'efemerides', 'noticias', 'tiempo'];

/** Solo los publicados según el catálogo; la categoría es el dominio de su ficha, más «Cuba». */
export function fichasPublicadas(catalogo: EntradaCatalogo[]): Ficha[] {
  return WIDGETS.flatMap((w) => {
    const entrada = catalogo.find((e) => e.slug === w.tipo);
    if (!entrada || entrada.estado === 'proximamente') return [];
    return [{ ...w, categorias: [...(DE_CUBA.includes(w.tipo) ? ['Cuba'] : []), entrada.categoria] }];
  });
}

const sinAcentos = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function filtrar(fichas: Ficha[], q: string, categoria: string): Ficha[] {
  const texto = sinAcentos(q.trim());
  return fichas.filter((f) => (!categoria || f.categorias.includes(categoria)) && (!texto || sinAcentos(`${f.titulo} ${f.resumen} ${f.tipo}`).includes(texto)));
}

export const VISTAS = ['tarjeta', 'compacto', 'cintillo'] as const;
export const TEMAS = ['claro', 'oscuro', 'automatico'] as const;
export type Vista = (typeof VISTAS)[number];
export type TemaWidget = (typeof TEMAS)[number];

export interface EstadoGaleria {
  q: string;
  categoria: string;
  vista: Vista;
  tema: TemaWidget;
  /** Widget abierto en el panel. */
  widget: string | null;
}

/** La URL la puede escribir cualquiera: todo lo que no esté en la lista vuelve a su valor por defecto. */
export function leerEstado(p: Partial<Record<keyof EstadoGaleria, string | undefined>>): EstadoGaleria {
  return {
    q: (p.q ?? '').slice(0, 60),
    categoria: (p.categoria ?? '').slice(0, 30),
    vista: VISTAS.find((v) => v === p.vista) ?? 'tarjeta',
    tema: TEMAS.find((t) => t === p.tema) ?? 'claro',
    widget: widgetDe(p.widget ?? '')?.id ?? null,
  };
}

/** Parámetros de la URL: los valores por defecto se omiten. */
export function aParametros(e: EstadoGaleria): Record<string, string> {
  return {
    ...(e.q && { q: e.q }),
    ...(e.categoria && { categoria: e.categoria }),
    ...(e.vista !== 'tarjeta' && { vista: e.vista }),
    ...(e.tema !== 'claro' && { tema: e.tema }),
    ...(e.widget && { widget: e.widget }),
  };
}

export const COLOR_MARCA = '#0B7A70';

export interface Ajustes {
  valores: Record<string, string>;
  vista: Vista;
  tema: TemaWidget;
  color: string;
}

/** Filtros efectivos: los de la galería más lo elegido en el panel; lo vacío o no válido se descarta. */
export function atributosElegidos(w: WidgetGaleria, valores: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries({ ...w.atributos, ...valores }).filter(([nombre, valor]) => tipos[w.tipo].filtros[nombre]?.test(valor)));
}

/** Los mismos parámetros que el widget enviará a la API. */
export function urlDeApi(w: WidgetGaleria, ajustes: Ajustes, urlApi: string, hoy = new Date()): string {
  const d = tipos[w.tipo];
  const parametros: Record<string, string> = {};
  for (const [nombre, valor] of Object.entries(atributosElegidos(w, ajustes.valores))) parametros[d.parametros?.[nombre] ?? nombre] = valor;
  for (const [nombre, valor] of Object.entries(d.porDefecto?.(ajustes.vista) ?? {})) parametros[nombre] ??= valor;
  if (w.tipo === 'efemerides') Object.assign(parametros, { dia: String(hoy.getDate()), mes: String(hoy.getMonth() + 1) });
  const consulta = new URLSearchParams(parametros).toString().replaceAll('%2F', '/').replaceAll('%2C', ',');
  return `${urlApi}${d.ruta}${consulta ? `?${consulta}` : ''}`;
}

/** Escapa valores para insertarlos en atributos HTML del fragmento generado. */
export const escapar = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const PESTANAS = [
  { id: 'html', texto: 'HTML' },
  { id: 'wordpress', texto: 'WordPress' },
  { id: 'angular', texto: 'Angular' },
  { id: 'react', texto: 'React' },
  { id: 'rest', texto: 'API REST' },
] as const;
export type Pestana = (typeof PESTANAS)[number]['id'];

export interface Bloque {
  titulo: string;
  codigo: string;
}

export function codigo(pestana: Pestana, w: WidgetGaleria, ajustes: Ajustes, origen: string, urlApi: string, hoy?: Date): { ayuda: string; bloques: Bloque[] } {
  // Solo marcadores: en el código generado nunca aparece una clave real.
  const atributos: [string, string][] = [
    ['tipo', w.tipo],
    ['clave-publica', 'mhhub_pub_TU_CLAVE_PUBLICA'],
    ...Object.entries(atributosElegidos(w, ajustes.valores)),
    ...(ajustes.tema !== 'claro' ? [['tema', ajustes.tema] as [string, string]] : []),
    ...(ajustes.vista !== 'tarjeta' ? [['distribucion', ajustes.vista] as [string, string]] : []),
    ...(ajustes.color.toUpperCase() !== COLOR_MARCA ? [['color', ajustes.color] as [string, string]] : []),
  ];
  const script = `<script src="${origen}/widgets/v1.js" defer></script>`;
  const etiqueta = (sangria: string, cierre = '></mh-hub-widget>') =>
    `${sangria}<mh-hub-widget\n${atributos.map(([n, v]) => `${sangria}  ${n}="${escapar(v)}"`).join('\n')}${cierre}`;
  switch (pestana) {
    case 'html':
      return { ayuda: 'El script una sola vez en la página; la etiqueta donde quieras el widget.', bloques: [{ titulo: 'HTML', codigo: `<!-- 1. Una sola vez -->\n${script}\n\n<!-- 2. Donde quieras verlo -->\n${etiqueta('')}` }] };
    case 'wordpress':
      return { ayuda: 'Añade un bloque «HTML personalizado» y pega todo. Si un plugin de seguridad bloquea scripts, permite este dominio.', bloques: [{ titulo: 'Bloque «HTML personalizado»', codigo: `${script}\n${etiqueta('')}` }] };
    case 'angular':
      return {
        ayuda: 'El script en index.html y CUSTOM_ELEMENTS_SCHEMA en el componente que use la etiqueta.',
        bloques: [
          { titulo: 'src/index.html', codigo: script },
          { titulo: 'componente.ts', codigo: `@Component({\n  schemas: [CUSTOM_ELEMENTS_SCHEMA],\n  template: \`\n${etiqueta('    ')}\n  \`,\n})\nexport class MiWidget {}` },
        ],
      };
    case 'react':
      return {
        ayuda: 'El script en index.html; después la etiqueta se usa como cualquier elemento HTML.',
        bloques: [
          { titulo: 'index.html', codigo: script },
          { titulo: 'MiWidget.jsx', codigo: `export const MiWidget = () => (\n${etiqueta('  ', ' />')}\n);` },
        ],
      };
    case 'rest': {
      const url = urlDeApi(w, ajustes, urlApi, hoy);
      return {
        ayuda: 'Los mismos datos sin widget. La clave privada va solo en tu servidor; en el navegador, la pública.',
        bloques: [
          { titulo: 'curl (servidor, clave privada)', codigo: `curl '${url}' \\\n  -H "X-API-Key: \${MH_CLAVE_API}"` },
          { titulo: 'fetch (navegador, clave pública)', codigo: `const respuesta = await fetch('${url}', {\n  headers: { 'X-API-Key': clavePublica },\n});\nif (!respuesta.ok) throw new Error('No se pudo consultar ${w.tipo}');\nconst { datos, metadatos } = await respuesta.json();` },
        ],
      };
    }
  }
}
