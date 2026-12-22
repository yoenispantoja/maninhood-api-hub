import type { Respuesta } from '../nucleo/cliente.js';
import type { TipoWidget } from '../nucleo/tipos.js';
import { iconoTiempo } from './iconos.js';
import { RED, competicionDe, diasDelTiempo, metaDeNoticia, miles, objeto, promedio, resultadoDe, texto } from './render-servicios.js';
import { enlaceSeguro, lugarDe, nodo, parDeDivisas, reloj } from './render.js';

/**
 * Cintillo: una sola línea. Cada servicio se reduce a una serie de piezas cortas; el
 * desplazamiento y los separadores son cosa de los estilos. Mismas reglas que en las
 * otras vistas: textContent, enlaces https y ningún dato inventado.
 */

type Dato = Record<string, unknown>;
type Pieza = (Node | string)[];

const valor = (v: string) => nodo('span', v, 'valor');
/** «Rótulo valor», o nada si la fuente no lo da. */
const par = (rotulo: string, v: string): Pieza[] => (v ? [[nodo('span', rotulo, 'secundario'), valor(v)]] : []);
const titular = (d: Dato, ahora: number): Pieza => [enlaceSeguro(texto(d['titulo']), texto(d['enlace'])), nodo('span', metaDeNoticia(d, ahora), 'secundario')];

const PIEZAS: Record<TipoWidget, (datos: Dato[], ahora: number) => Pieza[]> = {
  hora: (datos, ahora) => datos.map((d) => [lugarDe(d), reloj(texto(d['desplazamientoUtc']), ahora)]),
  divisas: (datos) => datos.map((d) => [parDeDivisas(d), valor(texto(d['tasa']))]),
  efemerides: (datos) => datos.map((d) => [valor(texto(d['anio'])), enlaceSeguro(texto(d['descripcion']) || texto(d['titulo']), texto(d['enlace']))]),
  noticias: (datos, ahora) => datos.map((d) => titular(d, ahora)),
  'noticias-deportes': (datos, ahora) => datos.map((d) => titular(d, ahora)),
  tiempo: (datos, ahora) => [
    [valor(texto(datos[0]?.['ciudad']))],
    ...diasDelTiempo(datos, ahora).map(({ rotulo, dato: d }): Pieza =>
      d['minima'] === undefined
        ? [rotulo, nodo('span', 'sin pronóstico', 'secundario')]
        : [nodo('span', rotulo, 'secundario'), iconoTiempo(texto(d['simbolo'])), texto(d['descripcion']), valor(`${texto(d['maxima'])}° / ${texto(d['minima'])}°`)],
    ),
  ],
  apagones: (datos) => {
    const parte = objeto(datos[0]?.['parte']);
    const mw = (v: unknown) => (typeof v === 'number' ? `${v} MW` : '');
    const [estado] = RED[texto(objeto(datos[0]?.['red'])['estado'])] ?? ['Estado de la red sin confirmar'];
    return [[valor(estado)], ...par('Afectación prevista', mw(parte['afectacionPrevistaMw'])), ...par('Disponibilidad', mw(parte['disponibilidadMw'])), ...par('Demanda', mw(parte['demandaMw']))];
  },
  horoscopo: (datos) => {
    const d = datos[0] ?? {};
    return [[valor(`${texto(d['simbolo'])} ${texto(d['nombre'])}`)], [texto(d['texto'])], ...par('Ánimo', texto(d['animo'])), ...par('Color', texto(d['color'])), [nodo('span', 'Entretenimiento: no es una predicción.', 'secundario')]];
  },
  paises: (datos) => {
    const d = datos[0] ?? {};
    return [[valor(`${texto(d['bandera'])} ${texto(d['nombre'])}`)], ...par('Capital', texto(d['capital'])), ...par('Población', miles(d['poblacion'])), ...par('Moneda', texto(d['moneda']))];
  },
  ciudades: (datos) => datos.map((d) => [texto(d['nombre']), valor(miles(d['poblacion']))]),
  'codigos-postales': (datos) => datos.map((d) => [valor(texto(d['codigo'])), texto(d['lugar']), nodo('span', texto(d['region']), 'secundario')]),
  marcadores: (datos) =>
    datos.map((d) => {
      const r = resultadoDe(d);
      const partido = nodo('span', `${r.local} ${r.tanteo} ${r.visitante}`, 'valor');
      const pieza = nodo('span', undefined, r.vivo ? 'vivo' : undefined);
      pieza.append(partido, ' ', nodo('span', r.estado, 'situacion'));
      return [nodo('span', competicionDe(d), 'secundario'), pieza];
    }),
  'beisbol-cubano': (datos) =>
    datos.map((d) => [
      nodo('span', `${texto(d['grupo'])} ${texto(d['posicion'])}.`, 'secundario'),
      texto(d['equipoNombre']) || texto(d['equipo']),
      valor([texto(d['jg']), texto(d['jp'])].every(Boolean) ? `${texto(d['jg'])}-${texto(d['jp'])}` : ''),
      nodo('span', promedio(d['pro']), 'secundario'),
    ]),
};

export function cintillo(tipo: TipoWidget, respuesta: Respuesta, ahora: number): HTMLDivElement {
  const lista = nodo('ul');
  for (const pieza of PIEZAS[tipo](respuesta.datos, ahora)) {
    const fila = nodo('li');
    fila.append(...pieza);
    lista.append(fila);
  }
  const pista = nodo('div', undefined, 'pista');
  pista.append(lista);
  const cinta = nodo('div', undefined, 'cinta');
  cinta.append(pista);
  return cinta;
}
