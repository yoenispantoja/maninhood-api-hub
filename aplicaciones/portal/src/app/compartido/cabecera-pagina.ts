import { Component, input } from '@angular/core';
import { FondoRed } from './fondo-red';

/**
 * Banda oscura compacta con la que abre cada página interior: sobretítulo, título (único h1)
 * y, por proyección de contenido, una entradilla opcional. Queda bajo la cabecera fija.
 */
@Component({
  selector: 'mh-cabecera-pagina',
  imports: [FondoRed],
  host: { class: 'superficie-profunda relative isolate block overflow-hidden bg-mh-deep text-white' },
  template: `
    <mh-fondo-red [suave]="true" />
    <div class="contenedor relative pb-10 pt-28 md:pb-14 md:pt-32">
      <p class="inline-flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.18em] text-mh-mint before:h-px before:w-8 before:bg-current before:content-['']">{{ sobretitulo() }}</p>
      <h1 class="mt-4 max-w-3xl text-3xl font-bold leading-tight !text-white sm:text-4xl">{{ titulo() }}</h1>
      <div class="mt-4 max-w-2xl leading-relaxed text-mh-deep-muted [&_a]:text-mh-mint [&_strong]:text-white">
        <ng-content />
      </div>
    </div>
    <div class="absolute inset-x-0 bottom-0 h-px bg-linear-to-r from-transparent via-mh-mint/40 to-transparent"></div>
  `,
})
export class CabeceraPagina {
  readonly sobretitulo = input.required<string>();
  readonly titulo = input.required<string>();
}
