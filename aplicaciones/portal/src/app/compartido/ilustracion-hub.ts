import { Component } from '@angular/core';

type Pt = [number, number];
const pts = (...p: Pt[]) => p.map(([x, y]) => `${x},${y}`).join(' ');

interface Caja {
  top: string;
  izq: string;
  der: string;
  /** Matiz de la caja: 'losa' (superficie de capa) o 'acento' (elemento destacado). */
  tono: 'losa' | 'acento' | 'claro';
}

/** Prisma isométrico 2:1: (cx, cy) es el centro de la base, a/b sus semiejes y h la altura. */
function caja(cx: number, cy: number, a: number, b: number, h: number, tono: Caja['tono']): Caja {
  return {
    top: pts([cx, cy - b - h], [cx + a, cy - h], [cx, cy + b - h], [cx - a, cy - h]),
    izq: pts([cx - a, cy - h], [cx, cy + b - h], [cx, cy + b], [cx - a, cy]),
    der: pts([cx, cy + b - h], [cx + a, cy - h], [cx + a, cy], [cx, cy + b]),
    tono,
  };
}

const CX = 215;
const A = 175;
const B = 87;
const GROSOR = 22;
/** Centros verticales de las tres capas: widgets, API e instantáneas. */
const CAPAS = [118, 268, 418];

/**
 * Ilustración isométrica propia del flujo del producto: widgets → API /v1 → instantáneas.
 * Es decorativa (el texto equivalente está en la página). Los paquetes de datos que bajan por
 * los conectores solo se animan si el usuario no pidió movimiento reducido.
 */
@Component({
  selector: 'mh-ilustracion-hub',
  host: { class: 'block', 'aria-hidden': 'true' },
  template: `
    <svg viewBox="0 0 620 560" class="h-auto w-full" fill="none">
      <defs>
        <radialGradient id="halo-hub" cx="38%" cy="50%" r="55%">
          <stop offset="0" stop-color="#5EEAD4" stop-opacity="0.28" />
          <stop offset="1" stop-color="#5EEAD4" stop-opacity="0" />
        </radialGradient>
        <linearGradient id="cara-losa" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#1C3330" />
          <stop offset="1" stop-color="#12211F" />
        </linearGradient>
      </defs>
      <ellipse cx="215" cy="300" rx="250" ry="260" fill="url(#halo-hub)" />

      <!-- Conectores entre capas con paquetes de datos -->
      @for (x of conectores; track x) {
        <line [attr.x1]="x" [attr.x2]="x" y1="140" y2="418" stroke="#5EEAD4" stroke-opacity="0.35" stroke-dasharray="3 7" />
      }
      @for (p of paquetes; track $index) {
        <circle class="paquete" [attr.cx]="p.x" [attr.cy]="p.y" r="3.5" fill="#5EEAD4" [style.animation-delay.s]="p.retardo" />
      }

      <!-- Capas, de abajo arriba -->
      @for (capa of capas; track capa.etiqueta) {
        <g>
          <polygon [attr.points]="capa.izq" fill="#0C2924" stroke="#5EEAD4" stroke-opacity="0.35" />
          <polygon [attr.points]="capa.der" fill="#0A1F1B" stroke="#5EEAD4" stroke-opacity="0.35" />
          <polygon [attr.points]="capa.top" fill="url(#cara-losa)" stroke="#5EEAD4" stroke-opacity="0.7" stroke-width="1.4" />
          <polygon [attr.points]="capa.rejilla" stroke="#5EEAD4" stroke-opacity="0.12" />
          @for (c of capa.cajas; track $index) {
            <polygon [attr.points]="c.izq" [attr.fill]="c.tono === 'acento' ? '#0B7A70' : '#1C3330'" stroke="#5EEAD4" stroke-opacity="0.5" />
            <polygon [attr.points]="c.der" [attr.fill]="c.tono === 'acento' ? '#09645C' : '#12211F'" stroke="#5EEAD4" stroke-opacity="0.5" />
            <polygon [attr.points]="c.top" [attr.fill]="c.tono === 'acento' ? '#5EEAD4' : '#24413B'" stroke="#99F6E4" stroke-opacity="0.8" />
          }
          @for (d of capa.cilindros; track $index) {
            <path [attr.d]="d.cuerpo" fill="#0B7A70" stroke="#5EEAD4" stroke-opacity="0.5" />
            <ellipse [attr.cx]="d.x" [attr.cy]="d.y" [attr.rx]="d.rx" [attr.ry]="d.ry" fill="#5EEAD4" fill-opacity="0.9" stroke="#99F6E4" />
            <path [attr.d]="d.banda" stroke="#99F6E4" stroke-opacity="0.45" />
          }
          <!-- Etiqueta lateral -->
          <line [attr.x1]="capa.etiquetaX - 24" [attr.x2]="capa.etiquetaX - 6" [attr.y1]="capa.etiquetaY" [attr.y2]="capa.etiquetaY" stroke="#5EEAD4" stroke-opacity="0.6" />
          <text [attr.x]="capa.etiquetaX" [attr.y]="capa.etiquetaY - 4" fill="#5EEAD4" font-size="11" font-weight="600" letter-spacing="1.6" style="font-family: var(--mh-font-mono)">{{ capa.etiqueta }}</text>
          <text [attr.x]="capa.etiquetaX" [attr.y]="capa.etiquetaY + 14" fill="#B5C9C5" font-size="13" style="font-family: var(--mh-font-body)">{{ capa.detalle }}</text>
        </g>
      }
    </svg>
  `,
  styles: `
    .paquete {
      animation: bajar 3.2s linear infinite;
    }
    @keyframes bajar {
      0% { transform: translateY(0); opacity: 0; }
      12% { opacity: 1; }
      88% { opacity: 1; }
      100% { transform: translateY(260px); opacity: 0; }
    }
    @media (prefers-reduced-motion: reduce) {
      .paquete { animation: none; opacity: 0.8; }
    }
  `,
})
export class IlustracionHub {
  protected readonly conectores = [CX - A, CX + A, CX];
  protected readonly paquetes = [
    { x: CX - A, y: 140, retardo: 0 },
    { x: CX + A, y: 140, retardo: 1.1 },
    { x: CX, y: 140, retardo: 2.1 },
  ];

  protected readonly capas = CAPAS.map((cy, i) => {
    const cajas: Caja[] = [];
    const cilindros: { cuerpo: string; banda: string; x: number; y: number; rx: number; ry: number }[] = [];
    if (i === 0) {
      // Widgets: tres piezas de distinta altura.
      cajas.push(caja(CX - 84, cy + 2, 28, 14, 30, 'losa'), caja(CX, cy - 2, 30, 15, 52, 'acento'), caja(CX + 84, cy + 2, 28, 14, 38, 'losa'));
    } else if (i === 1) {
      // API: una tubería de cuatro bloques bajos.
      cajas.push(caja(CX - 96, cy, 26, 13, 14, 'losa'), caja(CX - 32, cy, 26, 13, 14, 'acento'), caja(CX + 32, cy, 26, 13, 14, 'acento'), caja(CX + 96, cy, 26, 13, 14, 'losa'));
    } else {
      // Instantáneas: tres cilindros de almacenamiento.
      for (const dx of [-84, 0, 84]) {
        const x = CX + dx;
        const rx = 32;
        const ry = 15;
        const h = 38;
        const y = cy - h + 8;
        cilindros.push({
          x,
          y,
          rx,
          ry,
          cuerpo: `M${x - rx},${y} V${y + h} A${rx},${ry} 0 0 0 ${x + rx},${y + h} V${y} A${rx},${ry} 0 0 1 ${x - rx},${y} Z`,
          banda: `M${x - rx},${y + h / 2} A${rx},${ry} 0 0 0 ${x + rx},${y + h / 2}`,
        });
      }
    }
    return {
      etiqueta: ['WIDGETS', 'API /v1', 'INSTANTÁNEAS'][i] ?? '',
      detalle: ['Una etiqueta HTML', 'Claves, cuotas y ETag', 'Datos validados, con fuente'][i] ?? '',
      etiquetaX: CX + A + 32,
      etiquetaY: cy + 4,
      top: pts([CX, cy - B], [CX + A, cy], [CX, cy + B], [CX - A, cy]),
      izq: pts([CX - A, cy], [CX, cy + B], [CX, cy + B + GROSOR], [CX - A, cy + GROSOR]),
      der: pts([CX, cy + B], [CX + A, cy], [CX + A, cy + GROSOR], [CX, cy + B + GROSOR]),
      rejilla: pts([CX, cy - B * 0.5], [CX + A * 0.5, cy], [CX, cy + B * 0.5], [CX - A * 0.5, cy]),
      cajas,
      cilindros,
    };
  }).reverse();
}
