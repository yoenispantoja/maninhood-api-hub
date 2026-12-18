import { Component, input } from '@angular/core';

/**
 * Fotografía responsive: AVIF con respaldo WebP, tres anchos, tamaño intrínseco para evitar
 * saltos de maquetación y carga diferida salvo en la imagen principal. Los archivos y sus
 * créditos están en public/assets/imagenes/.
 */
@Component({
  selector: 'mh-foto',
  host: { class: 'block' },
  template: `
    <picture>
      <source type="image/avif" [attr.srcset]="srcset('avif')" [attr.sizes]="sizes()" />
      <source type="image/webp" [attr.srcset]="srcset('webp')" [attr.sizes]="sizes()" />
      <img
        [attr.src]="'/assets/imagenes/' + base() + '-' + anchos()[1] + '.webp'"
        [attr.alt]="alt()"
        [attr.width]="ancho()"
        [attr.height]="alto()"
        [attr.loading]="prioridad() ? 'eager' : 'lazy'"
        [attr.fetchpriority]="prioridad() ? 'high' : null"
        decoding="async"
        [class]="clase()"
      />
    </picture>
  `,
})
export class Foto {
  readonly base = input.required<string>();
  /** Anchos disponibles (tres, de menor a mayor). */
  readonly anchos = input.required<number[]>();
  /** Dimensiones de la variante mayor: fijan la relación de aspecto. */
  readonly ancho = input.required<number>();
  readonly alto = input.required<number>();
  readonly alt = input('');
  readonly sizes = input('100vw');
  readonly prioridad = input(false);
  readonly clase = input('size-full object-cover');

  protected srcset(formato: 'avif' | 'webp'): string {
    return this.anchos()
      .map((w) => `/assets/imagenes/${this.base()}-${w}.${formato} ${w}w`)
      .join(', ');
  }
}
