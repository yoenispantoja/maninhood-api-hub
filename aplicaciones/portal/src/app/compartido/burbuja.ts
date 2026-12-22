import { Component, input } from '@angular/core';
import { Icono, type NombreIcono } from './icono';

/** Consejo en forma de bocadillo: un icono que «habla» junto al texto. */
@Component({
  selector: 'mh-burbuja',
  imports: [Icono],
  host: { class: 'flex items-start gap-3' },
  template: `
    <span class="grid size-11 shrink-0 place-items-center rounded-full bg-mh-deep text-mh-mint"><mh-icono [nombre]="icono()" [tamano]="20" /></span>
    <div class="relative min-w-0 flex-1 rounded-mh-lg border border-mh-border bg-mh-surface px-4 py-3 text-sm leading-relaxed text-mh-text shadow-lg shadow-mh-deep/5 before:absolute before:-left-[7px] before:top-4 before:size-3 before:rotate-45 before:border-b before:border-l before:border-mh-border before:bg-mh-surface before:content-['']">
      <ng-content />
    </div>
  `,
})
export class Burbuja {
  readonly icono = input<NombreIcono>('idea');
}
