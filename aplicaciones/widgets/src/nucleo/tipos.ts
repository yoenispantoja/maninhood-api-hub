/**
 * Catálogo de widgets: ruta, atributos admitidos (lista permitida con validación), valores
 * por defecto e intervalos. Los intervalos respetan la cadencia de cada recolector: pedir
 * más a menudo gasta cuota sin traer datos nuevos.
 */

export type TipoWidget = 'hora' | 'divisas' | 'efemerides' | 'tiempo' | 'noticias' | 'apagones' | 'horoscopo' | 'paises' | 'ciudades' | 'codigos-postales' | 'marcadores' | 'beisbol-cubano' | 'noticias-deportes';

export interface DefinicionTipo {
  ruta: string;
  titulo: string;
  /** Título según los filtros, para distinguir variantes del mismo tipo; siempre de una lista propia. */
  tituloDe?: (filtros: Record<string, string>) => string;
  /** Filtros permitidos como atributos, con su validación. */
  filtros: Record<string, RegExp>;
  /** Atributos cuyo parámetro en la API se llama distinto (HTML no distingue mayúsculas y «tipo» ya elige el widget). */
  parametros?: Record<string, string>;
  /** Parámetros que se envían si el integrador no indica un valor válido. */
  porDefecto?: (distribucion: string) => Record<string, string>;
  /** Intervalo por defecto y mínimo entre consultas (segundos). */
  intervaloPorDefecto: number;
  intervaloMinimo: number;
}

const HORA = 3600;
const DIA = 86_400;
const CANTIDAD = /^([1-9]|10)$/;
const PAIS = /^[A-Za-z]{2}$/;

/** Último día (MMDD) de cada signo, de enero a diciembre; tras el 21/12 vuelve capricornio. */
const FIN_SIGNO: [number, string][] = [
  [119, 'capricornio'], [218, 'acuario'], [320, 'piscis'], [419, 'aries'], [520, 'tauro'], [620, 'geminis'],
  [722, 'cancer'], [822, 'leo'], [922, 'virgo'], [1022, 'libra'], [1121, 'escorpio'], [1221, 'sagitario'], [1231, 'capricornio'],
];

/** Sin signo indicado se muestra el de temporada (fecha del navegador). */
function signoDeTemporada(hoy = new Date()): string {
  const mmdd = (hoy.getMonth() + 1) * 100 + hoy.getDate();
  return FIN_SIGNO.find(([fin]) => mmdd <= fin)?.[1] ?? 'capricornio';
}

/** Estadísticas de béisbol con nombre propio (códigos del contrato de /v1/beisbol-cubano/lideres). */
export const ESTADISTICAS_BEISBOL: Record<'bateo' | 'pitcheo' | 'fildeo', Record<string, string>> = {
  bateo: { ave: 'promedio de bateo (AVE)', hr: 'jonrones (HR)', bi: 'carreras impulsadas (CI)', h: 'hits (H)', br: 'bases robadas (BR)', ops: 'OPS' },
  pitcheo: { pcl: 'efectividad (PCL)', so: 'ponches (SO)', jg: 'juegos ganados (JG)', js: 'juegos salvados (JS)' },
  fildeo: { a: 'asistencias (A)', po: 'outs realizados (O)', dp: 'doble plays (DP)', ave: 'promedio de fildeo (AVE)' },
};

export const tipos: Record<TipoWidget, DefinicionTipo> = {
  // La hora se calcula en local tras una consulta; solo se resincroniza por cambios de horario.
  hora: { ruta: '/v1/hora', titulo: 'Hora mundial', filtros: { zonas: /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}(,[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}){0,49}$/, ciudad: /^[\p{L}\p{M}0-9 .'-]{2,60}$/u, pais: PAIS }, intervaloPorDefecto: HORA, intervaloMinimo: HORA },
  divisas: { ruta: '/v1/divisas', titulo: 'Tipos de cambio', filtros: { base: /^[A-Za-z]{3}$/, mercado: /^(oficial-cuba|informal-cuba)$/ }, intervaloPorDefecto: HORA, intervaloMinimo: HORA },
  efemerides: {
    ruta: '/v1/efemerides',
    titulo: 'Efemérides',
    filtros: { dia: /^([1-9]|[12]\d|3[01])$/, mes: /^([1-9]|1[0-2])$/, categoria: /^(historia|ciencia|cultura|deporte)$/, 'tipo-efemeride': /^(destacadas|acontecimientos|nacimientos|fallecimientos|cuba)$/, cantidad: CANTIDAD },
    parametros: { 'tipo-efemeride': 'tipo' },
    porDefecto: (distribucion) => ({ cantidad: distribucion === 'cintillo' ? '3' : '5' }),
    intervaloPorDefecto: DIA,
    intervaloMinimo: DIA,
  },
  tiempo: {
    ruta: '/v1/tiempo',
    titulo: 'El tiempo',
    filtros: { 'ciudad-id': /^[a-z0-9-]{2,30}$/, dias: /^[12]$/, unidades: /^(metricas|imperiales)$/ },
    parametros: { 'ciudad-id': 'ciudadId' },
    porDefecto: () => ({ ciudadId: 'la-habana-cu', dias: '2' }),
    intervaloPorDefecto: HORA,
    intervaloMinimo: HORA,
  },
  noticias: {
    ruta: '/v1/noticias',
    titulo: 'Últimas noticias',
    filtros: { categoria: /^(cuba|migracion|deportes|internacional|economia|tecnologia|cultura|farandula|ciencia|salud|general)$/, fuente: /^[a-z0-9][a-z0-9-]{0,39}$/, cantidad: CANTIDAD },
    porDefecto: () => ({ cantidad: '5' }),
    intervaloPorDefecto: HORA,
    intervaloMinimo: HORA,
  },
  apagones: { ruta: '/v1/apagones', titulo: 'Apagones en Cuba', filtros: {}, intervaloPorDefecto: HORA, intervaloMinimo: HORA },
  horoscopo: {
    ruta: '/v1/horoscopo',
    titulo: 'Horóscopo del día',
    filtros: { signo: /^(aries|tauro|geminis|cancer|leo|virgo|libra|escorpio|sagitario|capricornio|acuario|piscis)$/ },
    porDefecto: () => ({ signo: signoDeTemporada() }),
    intervaloPorDefecto: DIA,
    intervaloMinimo: HORA * 6,
  },
  paises: { ruta: '/v1/paises', titulo: 'Ficha de país', filtros: { codigo: PAIS }, porDefecto: () => ({ codigo: 'CU' }), intervaloPorDefecto: DIA, intervaloMinimo: DIA },
  ciudades: { ruta: '/v1/ciudades', titulo: 'Principales ciudades', filtros: { pais: PAIS, cantidad: CANTIDAD }, porDefecto: () => ({ pais: 'CU', cantidad: '5' }), intervaloPorDefecto: DIA, intervaloMinimo: DIA },
  'codigos-postales': {
    ruta: '/v1/codigos-postales',
    titulo: 'Código postal',
    filtros: { pais: /^(AR|CO|ES|MX|US|UY)$/, codigo: /^[A-Za-z0-9]{2,10}$/ },
    porDefecto: () => ({ pais: 'ES', codigo: '28004', cantidad: '5' }),
    intervaloPorDefecto: DIA,
    intervaloMinimo: DIA,
  },
  marcadores: {
    ruta: '/v1/marcadores',
    titulo: 'Marcadores',
    filtros: {
      deporte: /^(futbol|baloncesto|beisbol|futbol-americano)$/,
      competicion: /^(premier-league|champions-league|europa-league|conference-league|bundesliga|eredivisie|nba|mlb|nfl)$/,
      estado: /^(programado|en_juego|final|aplazado|sin_resultado)$/,
      cantidad: CANTIDAD,
    },
    porDefecto: () => ({ cantidad: '8' }),
    // El recolector de marcadores pasa cada 15 minutos.
    intervaloPorDefecto: 900,
    intervaloMinimo: 900,
  },
  'beisbol-cubano': {
    // Los datos publicados son de la 65 Serie Nacional (temporada cerrada); cambiar al cargar la siguiente edición.
    tituloDe: ({ categoria = 'bateo', estadistica }) => {
      const nombres = ESTADISTICAS_BEISBOL[categoria as keyof typeof ESTADISTICAS_BEISBOL];
      const nombre = nombres?.[estadistica ?? (categoria === 'pitcheo' ? 'pcl' : 'ave')];
      return nombre ? `Líderes SNB65 · ${nombre}` : 'Líderes SNB65';
    },
    // Líderes y no tabla: con la Serie Nacional terminada, la federación ya no publica posiciones.
    ruta: '/v1/beisbol-cubano/lideres',
    titulo: 'Líderes SNB65',
    filtros: { categoria: /^(bateo|pitcheo|fildeo)$/, estadistica: /^[a-z0-9]{1,4}$/, equipo: /^(PRI|ART|IND|MAY|MTZ|IJV|CFG|VCL|SSP|CAV|CMG|LTU|HOL|GRA|SCU|GTM)$/, cantidad: CANTIDAD },
    porDefecto: () => ({ cantidad: '5' }),
    intervaloPorDefecto: HORA * 6,
    intervaloMinimo: HORA,
  },
  'noticias-deportes': {
    ruta: '/v1/noticias-deportes',
    titulo: 'Noticias deportivas',
    filtros: { deporte: /^(beisbol|futbol|baloncesto|boxeo|tenis|atletismo|otros)$/, fuente: /^[a-z0-9][a-z0-9-]{0,39}$/, cantidad: CANTIDAD },
    porDefecto: () => ({ cantidad: '5' }),
    intervaloPorDefecto: HORA,
    intervaloMinimo: HORA,
  },
};
