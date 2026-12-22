import { Component, computed, inject, input } from '@angular/core';
import { AJUSTES_ANUNCIOS, estadoHueco, type HuecoAnuncio } from '../nucleo/anuncios';

export type FormatoAnuncio = 'banner' | 'rectangulo' | 'en-lista';

const MEDIDAS: Record<FormatoAnuncio, string> = {
  banner: 'mx-auto w-full max-w-[728px] min-h-[100px] md:min-h-[90px]',
  rectangulo: 'mx-auto w-[300px] max-w-full min-h-[250px]',
  'en-lista': 'w-full h-full min-h-[250px]',
};

/**
 * Hueco publicitario con la altura reservada de antemano (sin saltos de maquetación).
 * No carga ningún script: solo deja el contenedor con sus identificadores. Apagado,
 * en desarrollo se dibuja su contorno y en los demás entornos no ocupa nada.
 */
@Component({
  selector: 'mh-espacio-anuncio',
  host: { class: 'block min-w-0', '[attr.hidden]': "estado === 'oculto' ? '' : null" },
  template: `
    @if (estado === 'activo') {
      <aside aria-label="Publicidad">
        <p class="mb-1 text-center text-[0.65rem] uppercase tracking-[0.18em] text-mh-text-muted">Publicidad</p>
        <div [class]="medidas()" [attr.data-editor]="ajustes.idEditor" [attr.data-hueco]="ajustes.huecos[hueco()]" [attr.data-posicion]="hueco()"></div>
      </aside>
    } @else if (estado === 'marcador') {
      <div aria-hidden="true" class="grid place-items-center rounded-mh-md border border-dashed border-mh-border text-center text-xs text-mh-text-muted" [class]="medidas()">
        <span>Espacio publicitario<br /><span class="font-mono text-[0.65rem]">{{ hueco() }}</span></span>
      </div>
    }
  `,
})
export class EspacioAnuncio {
  readonly hueco = input.required<HuecoAnuncio>();
  readonly formato = input<FormatoAnuncio>('banner');
  protected readonly ajustes = inject(AJUSTES_ANUNCIOS);
  protected readonly estado = estadoHueco(this.ajustes);
  protected readonly medidas = computed(() => MEDIDAS[this.formato()]);
}
