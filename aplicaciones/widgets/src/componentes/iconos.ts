/** Iconos meteorológicos propios, en trazos fijos: se crean como nodos SVG, nunca como HTML. */
const NUBE_ALTA = 'M7 14h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 5.6 4.2 4.2 0 0 0 7 14Z';
const ICONOS = {
  sol: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2M12 20v2M4.9 4.9l1.5 1.5M17.6 17.6l1.5 1.5M2 12h2M20 12h2M4.9 19.1l1.5-1.5M17.6 6.4l1.5-1.5'],
  claros: ['M9 3v1.5M3.8 5.2l1 1M2 10h1.5M6.2 11.5A3.5 3.5 0 0 1 12 8', 'M9 20h8a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 8 12.7 3.7 3.7 0 0 0 9 20Z'],
  nube: ['M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.6 4.2 4.2 0 0 0 7 18Z'],
  niebla: ['M4 9h16M6 13h14M4 17h12M9 5h10'],
  lluvia: [NUBE_ALTA, 'M8 17l-1 4M13 17l-1 4M18 17l-1 4'],
  tormenta: [NUBE_ALTA, 'M13 15l-3 4h4l-3 4'],
  nieve: [NUBE_ALTA, 'M8 18h.01M12 21h.01M16 18h.01M12 17h.01'],
} as const;

/** Símbolo de MET Norway (sin sufijo de día o noche) → icono. */
function iconoDe(simbolo: string): keyof typeof ICONOS {
  if (simbolo.includes('thunder')) return 'tormenta';
  if (simbolo.includes('snow') || simbolo.includes('sleet')) return 'nieve';
  if (simbolo.includes('rain')) return 'lluvia';
  if (simbolo === 'fog') return 'niebla';
  if (simbolo === 'clearsky') return 'sol';
  if (simbolo === 'fair' || simbolo === 'partlycloudy') return 'claros';
  return 'nube';
}

export function iconoTiempo(simbolo: string): SVGSVGElement {
  const SVG = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(SVG, 'svg');
  const atributos = { viewBox: '0 0 24 24', class: 'icono', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' };
  for (const [nombre, valor] of Object.entries(atributos)) svg.setAttribute(nombre, valor);
  for (const d of ICONOS[iconoDe(simbolo)]) {
    const trazo = document.createElementNS(SVG, 'path');
    trazo.setAttribute('d', d);
    svg.append(trazo);
  }
  return svg;
}
