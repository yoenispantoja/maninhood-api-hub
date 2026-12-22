import type { Respuesta } from '../nucleo/cliente.js';
import type { TipoWidget } from '../nucleo/tipos.js';
import { iconoTiempo } from './iconos.js';
import { enlaceSeguro, listar, nodo } from './render.js';

/**
 * Cuerpo propio de cada servicio. Como en render.ts, todo dato de la API entra con
 * textContent y un dato ausente se dice o se omite: nunca se rellena con un cero.
 */

type Dato = Record<string, unknown>;

export const texto = (valor: unknown) => (typeof valor === 'string' || typeof valor === 'number' ? String(valor) : '');
export const objeto = (valor: unknown): Dato => (valor && typeof valor === 'object' && !Array.isArray(valor) ? (valor as Dato) : {});
export const miles = (valor: unknown) => (typeof valor === 'number' ? new Intl.NumberFormat('es-ES', { useGrouping: 'always' }).format(valor) : '');

function caja(clase: string, ...hijos: (Node | string | null)[]): HTMLDivElement {
  const div = nodo('div', undefined, clase);
  div.append(...hijos.filter((h): h is Node | string => h !== null));
  return div;
}

/** Cifra destacada con su rótulo. */
const cifra = (rotulo: string, valor: string, clase = 'dato') => caja(clase, nodo('span', rotulo, 'rotulo'), nodo('strong', valor || 'sin dato'));

const ZONAS: Record<string, string> = {
  'miami-us': 'America/New_York',
  'tampa-us': 'America/New_York',
  'madrid-es': 'Europe/Madrid',
  'barcelona-es': 'Europe/Madrid',
  'montevideo-uy': 'America/Montevideo',
  'ciudad-de-mexico-mx': 'America/Mexico_City',
};
const MEDIO_DIA_MS = 12 * 3_600_000;

/**
 * La API da ventanas de 24 h desde la última lectura, no días naturales: cada una se rotula con el día
 * (en la zona de la ciudad) en el que cae su punto medio, así dos ventanas nunca comparten rótulo.
 * Las que ya terminaron se omiten mientras quede alguna vigente.
 */
export function diasDelTiempo(datos: Dato[], ahora: number): { rotulo: string; desde: string; dato: Dato }[] {
  const vigentes = datos.filter((d) => !(Date.parse(texto(d['hasta'])) <= ahora));
  return (vigentes.length > 0 ? vigentes : datos).map((d) => {
    const id = texto(d['ciudadId']);
    const zona = ZONAS[id] ?? (id.endsWith('-cu') ? 'America/Havana' : 'UTC');
    const inicio = Date.parse(texto(d['desde']));
    if (!Number.isFinite(inicio)) return { rotulo: 'Hoy', desde: '', dato: d };
    const fecha = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: zona }).format(ms);
    const medio = inicio + MEDIO_DIA_MS;
    const partes = new Intl.DateTimeFormat('es-ES', { timeZone: zona, weekday: 'short', day: 'numeric' }).formatToParts(medio);
    const corto = ['weekday', 'day'].map((t) => partes.find((p) => p.type === t)?.value ?? '').join(' ');
    const relativo = fecha(medio) === fecha(ahora) ? 'Hoy' : fecha(medio) === fecha(ahora + 2 * MEDIO_DIA_MS) ? 'Mañana' : '';
    const hora = new Intl.DateTimeFormat('es-ES', { timeZone: zona, hour: '2-digit', minute: '2-digit' }).format(inicio);
    return { rotulo: relativo ? `${relativo} · ${corto}` : corto, desde: `24 h desde las ${hora}`, dato: d };
  });
}

function tiempo(datos: Dato[], ahora: number): Node {
  const primero = datos[0] ?? {};
  const imperial = primero['unidades'] === 'imperiales';
  const lista = nodo('ul', undefined, 'dias');
  for (const { rotulo, desde, dato: d } of diasDelTiempo(datos, ahora)) {
    const fila = nodo('li');
    if (d['minima'] === undefined) {
      fila.append(nodo('span', rotulo, 'rotulo'), nodo('span', 'Sin pronóstico vigente', 'secundario'));
    } else {
      const grados = caja('grados', nodo('strong', `${texto(d['maxima'])}°`), nodo('span', `${texto(d['minima'])}°`, 'secundario'));
      grados.setAttribute('role', 'img');
      grados.setAttribute('aria-label', `Máxima ${texto(d['maxima'])} y mínima ${texto(d['minima'])} grados ${imperial ? 'Fahrenheit' : 'centígrados'}`);
      const lluvia = typeof d['lluvia'] === 'number' ? `Lluvia: ${d['lluvia'].toLocaleString('es-ES')} ${imperial ? 'in' : 'mm'}` : '';
      const detalle = [lluvia, desde].filter(Boolean).join(' · ');
      fila.append(iconoTiempo(texto(d['simbolo'])), caja('detalle', nodo('span', rotulo, 'rotulo'), nodo('span', texto(d['descripcion'])), nodo('span', detalle, 'secundario extra')), grados);
    }
    lista.append(fila);
  }
  return caja('cuerpo', nodo('p', [texto(primero['ciudad']), texto(primero['pais'])].filter(Boolean).join(', '), 'encabezado'), lista);
}

/** «hace 3 h»: más útil que una fecha completa en un titular reciente. */
export function antiguedad(fecha: string, ahora: number): string {
  const minutos = Math.round((ahora - Date.parse(fecha)) / 60_000);
  if (!Number.isFinite(minutos)) return '';
  if (minutos < 60) return `hace ${Math.max(minutos, 1)} min`;
  if (minutos < 1440) return `hace ${Math.round(minutos / 60)} h`;
  return `hace ${Math.round(minutos / 1440)} d`;
}

export const DEPORTES: Record<string, string> = { beisbol: 'Béisbol', futbol: 'Fútbol', baloncesto: 'Baloncesto', boxeo: 'Boxeo', tenis: 'Tenis', atletismo: 'Atletismo', 'futbol-americano': 'Fútbol americano' };

export const metaDeNoticia = (d: Dato, ahora: number) =>
  [DEPORTES[texto(d['deporte'])] ?? '', texto(objeto(d['fuente'])['nombre']), antiguedad(texto(d['fechaPublicacion']), ahora)].filter(Boolean).join(' · ');

function noticias(datos: Dato[], ahora: number): Node {
  const lista = nodo('ul', undefined, 'titulares');
  for (const d of datos) {
    const fila = nodo('li');
    fila.append(enlaceSeguro(texto(d['titulo']), texto(d['enlace'])), nodo('span', metaDeNoticia(d, ahora), 'secundario'));
    lista.append(fila);
  }
  return lista;
}

export const RED: Record<string, [string, string]> = {
  interconectado: ['Red interconectada', 'bien'],
  recuperacion: ['Red en recuperación', 'medio'],
  caida_total: ['Caída total de la red', 'mal'],
};

function apagones(datos: Dato[]): Node {
  const d = datos[0] ?? {};
  const parte = objeto(d['parte']);
  const mw = (v: unknown) => (typeof v === 'number' ? `${v} MW` : '');
  const [estado, tono] = RED[texto(objeto(d['red'])['estado'])] ?? ['Estado de la red sin confirmar', 'medio'];
  const unidades = Array.isArray(d['centrales']) ? d['centrales'].length : null;
  const disponible = parte['disponibilidadMw'];
  const demanda = parte['demandaMw'];
  let barra: HTMLElement | null = null;
  if (typeof disponible === 'number' && typeof demanda === 'number' && demanda > 0) {
    const cubierto = Math.min(100, Math.round((disponible / demanda) * 100));
    const tramo = nodo('span');
    tramo.style.width = `${cubierto}%`;
    barra = caja('barra extra', tramo);
    barra.setAttribute('role', 'img');
    barra.setAttribute('aria-label', `La disponibilidad cubre el ${cubierto} % de la demanda prevista`);
  }
  const fecha = texto(parte['fecha']).split('-').reverse().join('/');
  return caja(
    'cuerpo',
    nodo('p', estado, `insignia ${tono}`),
    caja('cifras', cifra('Afectación prevista', mw(parte['afectacionPrevistaMw']), 'dato principal'), cifra('Disponibilidad', mw(disponible)), cifra('Demanda', mw(demanda))),
    barra,
    nodo('p', [fecha && `Parte del ${fecha}`, unidades === null ? '' : `${unidades} ${unidades === 1 ? 'unidad' : 'unidades'} fuera de servicio`].filter(Boolean).join(' · '), 'secundario'),
  );
}

function horoscopo(datos: Dato[]): Node {
  const d = datos[0] ?? {};
  const simbolo = nodo('span', texto(d['simbolo']), 'simbolo');
  simbolo.setAttribute('aria-hidden', 'true');
  const frase = (rotulo: string, valor: unknown) => (texto(valor) ? caja('frase extra', nodo('span', rotulo, 'rotulo'), nodo('span', texto(valor))) : null);
  return caja(
    'cuerpo',
    caja('signo', simbolo, caja('detalle', nodo('strong', texto(d['nombre'])), nodo('span', texto(d['fechas']), 'secundario'))),
    nodo('p', texto(d['texto']), 'parrafo'),
    frase('Amor', d['amor']),
    frase('Trabajo', d['trabajo']),
    caja('chips', texto(d['animo']) ? nodo('span', `Ánimo: ${texto(d['animo'])}`) : null, texto(d['color']) ? nodo('span', `Color: ${texto(d['color'])}`) : null),
    nodo('p', 'Entretenimiento: no es una predicción.', 'secundario'),
  );
}

function paises(datos: Dato[]): Node {
  const d = datos[0] ?? {};
  const bandera = nodo('span', texto(d['bandera']), 'bandera');
  bandera.setAttribute('aria-hidden', 'true');
  const idiomas = Array.isArray(d['idiomas']) ? d['idiomas'].map((i) => texto(objeto(i)['nombre'])).filter(Boolean).join(', ') : '';
  return caja(
    'cuerpo',
    caja('signo', bandera, caja('detalle', nodo('strong', texto(d['nombre'])), nodo('span', texto(d['continente']), 'secundario'))),
    caja(
      'cifras',
      cifra('Capital', texto(d['capital'])),
      cifra('Población', miles(d['poblacion'])),
      cifra('Moneda', texto(d['moneda'])),
      cifra('Prefijo', texto(d['prefijoTelefonico']), 'dato extra'),
      idiomas ? cifra('Idiomas', idiomas, 'dato extra') : null,
    ),
  );
}

function ciudades(datos: Dato[]): Node {
  const lista = nodo('ol', undefined, 'ciudades-lista');
  for (const d of datos) {
    const sub = [d['esCapital'] ? 'Capital' : '', texto(d['region'])].filter(Boolean).join(' · ');
    const fila = nodo('li');
    fila.append(caja('detalle', nodo('span', texto(d['nombre'])), nodo('span', sub, 'secundario extra')), nodo('span', miles(d['poblacion']), 'valor'));
    lista.append(fila);
  }
  return lista;
}

function codigosPostales(datos: Dato[]): Node {
  const lista = nodo('ul');
  for (const d of datos) {
    const zona = [...new Set([texto(d['subregion']), texto(d['region'])])].filter(Boolean).join(', ');
    const fila = nodo('li');
    fila.append(nodo('span', texto(d['codigo']), 'codigo'), caja('detalle', nodo('span', texto(d['lugar'])), nodo('span', zona, 'secundario')));
    lista.append(fila);
  }
  return lista;
}

const COMPETICIONES: Record<string, string> = {
  'premier-league': 'Premier League',
  'champions-league': 'Champions League',
  'europa-league': 'Europa League',
  'conference-league': 'Conference League',
  bundesliga: 'Bundesliga',
  eredivisie: 'Eredivisie',
  nba: 'NBA',
  mlb: 'MLB',
  nfl: 'NFL',
};
export const competicionDe = (d: Dato) => COMPETICIONES[texto(d['competicion'])] ?? texto(d['competicion']);
const nombreEquipo = (d: Dato, lado: 'local' | 'visitante') => texto(objeto(d[lado])['nombre']);

/** «2 – 1», o «vs» si se desconoce: nunca se inventa un 0-0. La fuente no da el minuto, solo el estado. */
export function resultadoDe(d: Dato): { local: string; visitante: string; tanteo: string; estado: string; vivo: boolean } {
  const marcador = objeto(d['marcador']);
  const hay = typeof marcador['local'] === 'number' && typeof marcador['visitante'] === 'number';
  const estado = texto(d['estado']);
  const inicio = new Date(texto(d['fechaHoraUtc']));
  const cuando = Number.isFinite(inicio.getTime())
    ? new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(inicio)
    : 'Por programar';
  const nombres: Record<string, string> = { en_juego: 'En juego', final: 'Final', aplazado: 'Aplazado', sin_resultado: 'Sin resultado', programado: cuando };
  return {
    local: nombreEquipo(d, 'local'),
    visitante: nombreEquipo(d, 'visitante'),
    tanteo: hay ? `${texto(marcador['local'])} – ${texto(marcador['visitante'])}` : 'vs',
    estado: nombres[estado] ?? estado,
    vivo: estado === 'en_juego',
  };
}

function agrupar(datos: Dato[], clave: (d: Dato) => string): [string, Dato[]][] {
  const grupos = new Map<string, Dato[]>();
  for (const d of datos) grupos.set(clave(d), [...(grupos.get(clave(d)) ?? []), d]);
  return [...grupos];
}

function marcadores(datos: Dato[]): Node {
  return caja(
    'cuerpo',
    ...agrupar(datos, competicionDe).map(([competicion, partidos]) => {
      const lista = nodo('ul');
      for (const d of partidos) {
        const r = resultadoDe(d);
        const fila = nodo('li', undefined, r.vivo ? 'partido vivo' : 'partido');
        fila.append(nodo('span', r.local, 'local'), nodo('strong', r.tanteo, 'tanteo'), nodo('span', r.visitante), nodo('span', r.estado, 'situacion'));
        lista.append(fila);
      }
      return caja('grupo', nodo('p', competicion, 'rotulo'), lista);
    }),
  );
}

/** Promedio como se escribe en béisbol (.667); null si la fuente no lo publica. */
export const promedio = (valor: unknown) => (typeof valor === 'number' ? valor.toFixed(3).replace(/^0/, '') : '');

function beisbolCubano(datos: Dato[]): Node {
  return caja(
    'cuerpo',
    ...agrupar(datos, (d) => texto(d['grupo'])).map(([grupo, equipos]) => {
      const lista = nodo('ol', undefined, 'tabla');
      for (const d of equipos) {
        const fila = nodo('li');
        fila.append(
          nodo('span', texto(d['posicion']), 'secundario'),
          nodo('span', texto(d['equipoNombre']) || texto(d['equipo'])),
          nodo('span', [texto(d['jg']), texto(d['jp'])].every(Boolean) ? `${texto(d['jg'])}-${texto(d['jp'])}` : '', 'valor'),
          nodo('span', promedio(d['pro']), 'secundario'),
          nodo('span', texto(d['dif']), 'secundario extra'),
        );
        lista.append(fila);
      }
      return caja('grupo', nodo('p', grupo, 'rotulo'), lista);
    }),
  );
}

const RENDER: Partial<Record<TipoWidget, (datos: Dato[], ahora: number) => Node>> = {
  tiempo,
  noticias,
  apagones,
  horoscopo,
  paises,
  ciudades,
  'codigos-postales': codigosPostales,
  marcadores,
  'beisbol-cubano': beisbolCubano,
  'noticias-deportes': noticias,
};

export function cuerpoWidget(tipo: TipoWidget, respuesta: Respuesta, ahora: number): Node {
  if (respuesta.datos.length === 0) return nodo('p', 'Sin resultados para esta consulta.', 'estado');
  return RENDER[tipo]?.(respuesta.datos, ahora) ?? listar(tipo, respuesta, ahora);
}
