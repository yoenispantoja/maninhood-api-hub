import { Component, computed, input } from '@angular/core';

/**
 * Iconos propios en línea (rejilla 24×24, trazo redondeado): evitan una dependencia
 * y cualquier petición de red. Cada entrada es una lista de trazos SVG.
 */
const trazos = {
  reloj: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z', 'M12 6v6l4 2'],
  calendario: ['M8 2v4M16 2v4M3 10h18', 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z'],
  divisas: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z', 'M15 9.5A3 3 0 0 0 12 8c-1.7 0-3 1-3 2.2 0 3 6 1.5 6 4.3 0 1.2-1.3 2.2-3 2.2a3 3 0 0 1-3-1.5', 'M12 6v2M12 16v2'],
  nube: ['M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z'],
  periodico: ['M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2', 'M18 14h-8M15 18h-5M10 6h8v4h-8V6Z'],
  trofeo: ['M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16', 'M10 14.7V17c0 .6-.5 1-1.1 1.2C7.8 18.8 7 20.2 7 22M14 14.7V17c0 .6.5 1 1.1 1.2 1.1.6 1.9 2 1.9 3.8', 'M18 2H6v7a6 6 0 0 0 12 0V2Z'],
  dado: ['M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z', 'M8 8h.01M16 8h.01M8 16h.01M16 16h.01M12 12h.01'],
  estrella: ['M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6.1L12 16.6 6.6 19.6l1.2-6.1L3.3 9.3l6.1-.7L12 3Z'],
  escudo: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z', 'm9 12 2 2 4-4'],
  rayo: ['M13 2 3 14h9l-1 8 10-12h-9l1-8Z'],
  codigo: ['m16 18 6-6-6-6M8 6l-6 6 6 6'],
  llave: ['M21 2l-9.6 9.6M15.5 7.5l3 3L22 7l-3-3', 'M7.5 10.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z'],
  modulos: ['M4 3h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z', 'M15 3h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z', 'M15 14h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1Z', 'M4 14h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1Z'],
  diagonal: ['M7 17 17 7M8 7h9v9'],
  izquierda: ['M19 12H5M12 19l-7-7 7-7'],
  derecha: ['M5 12h14M12 5l7 7-7 7'],
  menu: ['M4 6h16M4 12h16M4 18h16'],
  cerrar: ['M18 6 6 18M6 6l12 12'],
  sol: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z', 'M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4'],
  luna: ['M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z'],
  base: ['M12 2c4.4 0 8 1.1 8 2.5S16.4 7 12 7 4 5.9 4 4.5 7.6 2 12 2Z', 'M4 4.5v15C4 20.9 7.6 22 12 22s8-1.1 8-2.5v-15', 'M4 12c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5'],
  libro: ['M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14Z', 'M20 17v4H6.5a2.5 2.5 0 0 1 0-4'],
  terminal: ['m4 17 6-6-6-6M12 19h8'],
  pulso: ['M22 12h-4l-3 9L9 3l-3 9H2'],
  pausa: ['M8 5v14M16 5v14'],
  reproducir: ['M7 4v16l13-8L7 4Z'],
} satisfies Record<string, string[]>;

export type NombreIcono = keyof typeof trazos;

/** Icono por servicio del catálogo. */
export const iconoDeServicio: Record<string, NombreIcono> = {
  hora: 'reloj',
  efemerides: 'calendario',
  divisas: 'divisas',
  tiempo: 'nube',
  noticias: 'periodico',
  deportes: 'trofeo',
  bolita: 'dado',
  horoscopo: 'estrella',
};

@Component({
  selector: 'mh-icono',
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" [attr.stroke-width]="grosor()" stroke-linecap="round" stroke-linejoin="round" [style.width.px]="tamano()" [style.height.px]="tamano()">
    @for (d of lista(); track $index) {
      <path [attr.d]="d" />
    }
  </svg>`,
})
export class Icono {
  readonly nombre = input.required<NombreIcono>();
  readonly tamano = input(20);
  readonly grosor = input(1.75);
  protected readonly lista = computed(() => trazos[this.nombre()]);
}
