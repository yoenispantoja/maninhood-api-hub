import { Component } from '@angular/core';
import { Revelar } from '../../compartido/movimiento';
import { VistaWidget } from '../../compartido/vista-widget';

/**
 * Maquetas de sitios que combinan varios widgets. El sitio es inventado (bloques grises y
 * nombres genéricos, rotulado como ejemplo); los datos de cada widget son los reales.
 */
@Component({
  selector: 'mh-casos-uso',
  imports: [Revelar, VistaWidget],
  template: `
    <section aria-labelledby="casos" class="contenedor py-16">
      <p class="sobretitulo">Casos de uso</p>
      <h2 id="casos" class="mt-3 text-3xl font-bold sm:text-4xl">Así quedan dentro de una web</h2>
      <p class="mt-3 max-w-2xl text-mh-text-muted">Los sitios son maquetas de ejemplo; los datos de cada widget son los que da la API ahora mismo.</p>

      <figure class="mt-10 overflow-hidden rounded-mh-lg border border-mh-border shadow-xl shadow-mh-deep/10" mhRevelar>
        <figcaption class="flex items-center gap-2 border-b border-mh-border bg-mh-surface-raised px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-mh-text-muted">
          <span class="flex gap-1.5" aria-hidden="true"><i class="size-2.5 rounded-full bg-mh-border"></i><i class="size-2.5 rounded-full bg-mh-border"></i><i class="size-2.5 rounded-full bg-mh-border"></i></span>
          Ejemplo · portal de noticias cubano
        </figcaption>
        <div class="bg-mh-surface-muted">
          <div class="flex items-center justify-between bg-mh-deep px-5 py-4 text-white">
            <span class="text-lg font-extrabold">El Portal de Ejemplo</span>
            <span class="hidden gap-5 text-sm text-mh-deep-muted sm:flex" aria-hidden="true"><span>Cuba</span><span>Economía</span><span>Deportes</span></span>
          </div>
          <div class="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div class="grid content-start gap-4">
              <mh-vista-widget tipo="divisas" distribucion="cintillo" />
              <mh-vista-widget tipo="noticias" />
              <mh-vista-widget tipo="efemerides" />
            </div>
            <div class="grid content-start gap-4">
              <mh-vista-widget tipo="apagones" />
              <mh-vista-widget tipo="tiempo" distribucion="compacto" />
            </div>
          </div>
        </div>
      </figure>

      <div class="mt-8 grid gap-8 xl:grid-cols-2">
        <figure class="overflow-hidden rounded-mh-lg border border-mh-border shadow-xl shadow-mh-deep/10" mhRevelar>
          <figcaption class="border-b border-mh-border bg-mh-surface-raised px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-mh-text-muted">Ejemplo · blog de la diáspora</figcaption>
          <div class="grid gap-5 bg-mh-surface p-5 sm:grid-cols-[minmax(0,1fr)_17rem]">
            <div aria-hidden="true" class="grid content-start gap-3">
              <p class="text-xl font-bold">Crónicas desde lejos</p>
              <div class="h-32 rounded-mh-md bg-mh-surface-raised"></div>
              @for (ancho of lineas; track $index) { <div class="h-3 rounded bg-mh-surface-raised" [style.width.%]="ancho"></div> }
            </div>
            <div class="grid content-start gap-3">
              <mh-vista-widget tipo="hora" distribucion="compacto" />
              <mh-vista-widget tipo="horoscopo" distribucion="compacto" />
            </div>
          </div>
        </figure>

        <figure class="overflow-hidden rounded-mh-lg border border-mh-border shadow-xl shadow-mh-deep/10" mhRevelar="100">
          <figcaption class="border-b border-mh-border bg-mh-surface-raised px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-mh-text-muted">Ejemplo · tienda de barrio con envíos</figcaption>
          <div class="grid gap-4 bg-mh-surface p-5">
            <mh-vista-widget tipo="divisas" distribucion="cintillo" />
            <div aria-hidden="true" class="grid grid-cols-3 gap-3">
              @for (n of [1, 2, 3]; track n) {
                <div class="grid gap-2"><div class="aspect-square rounded-mh-md bg-mh-surface-raised"></div><div class="h-3 w-3/4 rounded bg-mh-surface-raised"></div></div>
              }
            </div>
            <div class="grid gap-4 sm:grid-cols-2">
              <mh-vista-widget tipo="codigos-postales" distribucion="compacto" />
              <mh-vista-widget tipo="tiempo" distribucion="compacto" />
            </div>
          </div>
        </figure>
      </div>
    </section>
  `,
})
export class CasosUso {
  protected readonly lineas = [100, 92, 97, 60, 100, 88, 94, 40];
}
