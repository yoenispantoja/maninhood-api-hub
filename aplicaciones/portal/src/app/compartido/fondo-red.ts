import { Component, input } from '@angular/core';
import { Paralaje } from './movimiento';

/** Nodos de la red decorativa (coordenadas en un lienzo de 1200×700). */
const NODOS: [number, number][] = [
  [90, 140], [260, 70], [380, 210], [560, 110], [720, 230], [880, 90], [1040, 190], [1130, 340],
  [980, 470], [820, 400], [640, 520], [450, 430], [270, 540], [120, 430], [330, 340], [760, 600],
];
/** Pares de índices unidos por una línea. */
const ENLACES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 4], [9, 10], [10, 11],
  [11, 12], [12, 13], [13, 0], [11, 14], [14, 2], [14, 13], [10, 15], [15, 8], [3, 9],
];

/**
 * Fondo original de las superficies profundas: rejilla, red de nodos y resplandores suaves,
 * en dos capas con paralaje. Es decoración pura (aria-hidden) y no carga ninguna imagen.
 */
@Component({
  selector: 'mh-fondo-red',
  imports: [Paralaje],
  host: { class: 'pointer-events-none absolute inset-0 overflow-hidden', 'aria-hidden': 'true' },
  template: `
    <div class="absolute inset-0 bg-[radial-gradient(60%_70%_at_82%_20%,rgba(94,234,212,0.16),transparent_70%),radial-gradient(45%_55%_at_8%_95%,rgba(14,148,136,0.28),transparent_70%)]"></div>

    <div class="absolute -inset-x-4 -top-32 -bottom-16" [mhParalaje]="0.12">
      <svg class="size-full" viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice">
        <defs>
          <pattern id="rejilla-red" width="48" height="48" patternUnits="userSpaceOnUse">
            <path d="M48 0H0V48" fill="none" stroke="#5EEAD4" stroke-opacity="0.07" stroke-width="1" />
          </pattern>
          <radialGradient id="mascara-red" cx="65%" cy="35%" r="75%">
            <stop offset="0" stop-color="#fff" />
            <stop offset="1" stop-color="#fff" stop-opacity="0" />
          </radialGradient>
          <mask id="velo-red"><rect width="1200" height="700" fill="url(#mascara-red)" /></mask>
        </defs>
        <rect width="1200" height="700" fill="url(#rejilla-red)" mask="url(#velo-red)" />
      </svg>
    </div>

    <div class="absolute -inset-x-4 -top-32 -bottom-16" [mhParalaje]="0.28" [class.opacity-60]="suave()">
      <svg class="size-full" viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice">
        <g stroke="#5EEAD4" stroke-opacity="0.22" stroke-width="1">
          @for (e of enlaces; track $index) {
            <line [attr.x1]="e.x1" [attr.y1]="e.y1" [attr.x2]="e.x2" [attr.y2]="e.y2" />
          }
        </g>
        @for (n of nodos; track $index) {
          <circle [attr.cx]="n[0]" [attr.cy]="n[1]" r="3.5" fill="#5EEAD4" fill-opacity="0.75" />
          @if ($index % 3 === 0) {
            <circle class="nodo-pulso" [style.animation-delay.s]="$index * 0.45" [attr.cx]="n[0]" [attr.cy]="n[1]" r="9" fill="none" stroke="#5EEAD4" stroke-opacity="0.5" />
          }
        }
        <!-- Glifos de código como motivo: llaves, etiqueta y barra de petición. -->
        <g fill="none" stroke="#5EEAD4" stroke-opacity="0.2" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M1040 540c-14 0-18 6-18 20v10c0 8-4 12-12 14 8 2 12 6 12 14v10c0 14 4 20 18 20" />
          <path d="M1090 540c14 0 18 6 18 20v10c0 8 4 12 12 14-8 2-12 6-12 14v10c0 14-4 20-18 20" />
          <path d="M70 600l-26 22 26 22M130 600l26 22-26 22M110 592l-20 60" />
        </g>
      </svg>
    </div>
  `,
})
export class FondoRed {
  /** En bandas compactas la red se atenúa para no competir con el título. */
  readonly suave = input(false);
  protected readonly nodos = NODOS;
  protected readonly enlaces = ENLACES.map(([a, b]) => {
    const [x1, y1] = NODOS[a] ?? [0, 0];
    const [x2, y2] = NODOS[b] ?? [0, 0];
    return { x1, y1, x2, y2 };
  });
}
