import { Component, computed, input } from '@angular/core';
import { textoEstado, type EstadoCatalogo } from '../catalogo';

/** Insignia de estado: texto + forma (círculo, cuadrado, anillo), nunca solo color. */
@Component({
  selector: 'mh-estado-servicio',
  template: `<span class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium" [class]="clases()">
    <span aria-hidden="true" class="inline-block size-2 rounded-full border border-current" [class.bg-current]="estado() !== 'proximamente'" [class.rounded-none]="estado() === 'datos-de-prueba'"></span>{{ texto() }}
  </span>`,
})
export class EstadoServicio {
  readonly estado = input.required<EstadoCatalogo>();
  protected readonly texto = computed(() => textoEstado[this.estado()]);
  protected readonly clases = computed(
    () =>
      ({
        disponible: 'border-mh-success text-mh-success',
        'datos-de-prueba': 'border-mh-warning text-mh-warning',
        proximamente: 'border-mh-border text-mh-text-muted',
      })[this.estado()],
  );
}
