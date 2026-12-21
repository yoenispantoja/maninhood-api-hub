import { z } from 'zod';
import { listaCsv, parametroCantidad, parametroPagina } from '../comunes.ts';
import { esquemaNoticia, esquemaNoticiaPublica } from './noticias.ts';

/**
 * /v1/noticias-deportes: titulares deportivos en español. Es la categoría «deportes» de la MISMA edición de
 * /v1/noticias (mismo motor, mismas fuentes aprobadas, mismo elemento y campo `fuente`) con un filtro `deporte`.
 * No tiene recopilación propia: cero llamadas externas y cero escrituras de KV adicionales.
 *
 * El deporte lo decide `clasificarDeporte`, una función pura con reglas de palabras completas, sin IA ni
 * llamadas, que se aplica al servir. Las reglas están aquí para poder probarse y revisarse.
 */

export const deportesNoticias = ['beisbol', 'futbol', 'baloncesto', 'boxeo', 'tenis', 'atletismo', 'otros'] as const;
export type DeporteNoticia = (typeof deportesNoticias)[number];
export const camposNoticiasDeportes = ['id', 'titulo', 'resumen', 'enlace', 'fuente', 'fechaPublicacion', 'categorias', 'etiquetas', 'idioma', 'imagen', 'frescura', 'deporte'] as const;

const slug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/);

export const esquemaConsultaNoticiasDeportes = z.strictObject({
  deporte: z.enum(deportesNoticias).optional().meta({ description: `Deporte (${deportesNoticias.join(', ')}). «otros» agrupa lo que no encaja en los demás.`, example: 'beisbol' }),
  fuente: slug.optional().meta({ description: 'Identificador de la fuente (ver campo fuente.id).', example: 'cibercuba' }),
  etiqueta: slug.optional().meta({ description: 'Etiqueta temática, p. ej. beisbol.', example: 'beisbol' }),
  fecha: z.iso.date().optional().meta({ description: 'Día de publicación (AAAA-MM-DD, UTC).', example: '2026-12-18' }),
  q: z.string().trim().min(2).max(60).optional().meta({ description: 'Texto a buscar en titular y resumen (sin distinguir tildes).', example: 'serie nacional' }),
  cantidad: parametroCantidad.optional().meta({ description: 'Elementos por página (1–50, por defecto 20).' }),
  pagina: parametroPagina.optional().meta({ description: 'Página (1–10).' }),
  campos: listaCsv(camposNoticiasDeportes, camposNoticiasDeportes.length)
    .optional()
    .meta({ description: `Campos a devolver: ${camposNoticiasDeportes.join(', ')}. Siempre se incluyen id y enlace.` }),
});

export const esquemaNoticiaDeportiva = esquemaNoticiaPublica.extend({ deporte: z.enum(deportesNoticias) });
export const esquemaDatosNoticiasDeportes = z.array(esquemaNoticiaDeportiva.partial().required({ id: true, enlace: true }));

// ---------------------------------------------------------------------------------------------------------------
// Clasificación por deporte

/** Reglas por deporte: alternativas separadas por «|»; «*» final = prefijo. Se comparan sin tildes ni mayúsculas. */
export const reglasDeporte: Readonly<Record<Exclude<DeporteNoticia, 'otros'>, string>> = {
  beisbol:
    'beisbol|baseball*|baseball5|softbol|pelota|pelotero*|grandes ligas|mlb|serie nacional|snb|jonron|jonrones|lanzador*|bateador*|pitcher*|ponche*|playoffs de beisbol|industriales|alazanes|yankees|dodgers|medias rojas|liga cubana',
  futbol:
    'futbol|futbolista*|champions league|liga de campeones|europa league|laliga|la liga|premier league|bundesliga|serie a|libertadores|mundial de clubes|eliminatorias|mundial de futbol|real madrid|barca|atletico de madrid|bayern|juventus|inter de milan|manchester|liverpool|arsenal|chelsea|messi|mbappe|haaland|gol|goles|golazo|portero*|delantero*',
  baloncesto: 'baloncesto|basquet|basquetbol|nba|wnba|euroliga|ncaa baloncesto|triple doble|lakers|celtics|warriors',
  boxeo: 'boxeo|boxeador*|boxear|nocaut|knockout|peso pesado|peso welter|campeon mundial de boxeo|pugil*|combate de boxeo',
  tenis: 'tenis|tenista*|wimbledon|roland garros|abierto de australia|us open|atp|wta|copa davis|djokovic|alcaraz|sinner|nadal',
  atletismo: 'atletismo|atleta*|maraton|media maraton|velocista*|salto con pertiga|salto de longitud|lanzamiento de jabalina|lanzamiento de bala|100 metros|200 metros|400 metros|relevos|diamond league|decatlon|heptatlon|marcha atletica',
};

const plano = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const escapar = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const patrones = Object.entries(reglasDeporte).map(([deporte, valor]) => {
  const alternativas = valor.split('|').map((a) => {
    const prefijo = a.endsWith('*');
    return `${escapar(plano(a.replace(/\*+$/, ''))).replace(/ /g, '\\s+')}${prefijo ? '[a-z0-9]*' : ''}`;
  });
  return { deporte: deporte as Exclude<DeporteNoticia, 'otros'>, patron: new RegExp(`(?:^| )(?:${alternativas.join('|')})(?= |$)`, 'g') };
});
/** Una etiqueta de deporte que ya trae la fuente (o las reglas de la edición) pesa más que una palabra suelta. */
const PESO_ETIQUETA = 3;
const ETIQUETA_A_DEPORTE: Readonly<Record<string, DeporteNoticia>> = { beisbol: 'beisbol', futbol: 'futbol', baloncesto: 'baloncesto', boxeo: 'boxeo', tenis: 'tenis', atletismo: 'atletismo' };

/**
 * Deporte de un titular: gana el que más palabras de sus reglas aparezcan (las del titular, el resumen y las
 * etiquetas); una etiqueta de deporte explícita suma {@link PESO_ETIQUETA}. Sin ninguna pista: «otros».
 * Empates: el orden de `reglasDeporte` (béisbol primero, por la audiencia del servicio).
 */
export function clasificarDeporte(noticia: { titulo: string; resumen: string | null; etiquetas: readonly string[] }): DeporteNoticia {
  const texto = plano(`${noticia.titulo} ${noticia.resumen ?? ''} ${noticia.etiquetas.join(' ')}`);
  let mejor: DeporteNoticia = 'otros';
  let puntos = 0;
  for (const { deporte, patron } of patrones) {
    const aciertos = new Set(texto.match(patron)?.map((m) => m.trim()));
    const total = aciertos.size + (noticia.etiquetas.some((e) => ETIQUETA_A_DEPORTE[e] === deporte) ? PESO_ETIQUETA : 0);
    if (total > puntos) {
      mejor = deporte;
      puntos = total;
    }
  }
  return mejor;
}

export type NoticiaDeportiva = z.infer<typeof esquemaNoticiaDeportiva>;
export type NoticiaBase = z.infer<typeof esquemaNoticia>;
