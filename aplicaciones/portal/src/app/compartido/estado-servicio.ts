import { Component, computed, input } from '@angular/core';
import { textoEstado, type EstadoCatalogo } from '../catalogo';
import { Icono, type NombreIcono } from './icono';

/** Insignia de estado: icono + texto, nunca solo color. */
@Component({
  selector: 'mh-estado-servicio',
  imports: [Icono],
  template: `<span class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium" [class]="clases()">
    <mh-icono [nombre]="icono()" [tamano]="13" [grosor]="2.25" />{{ texto() }}
  </span>`,
})
export class EstadoServicio {
  readonly estado = input.required<EstadoCatalogo>();
  protected readonly texto = computed(() => textoEstado[this.estado()]);
  protected readonly icono = computed<NombreIcono>(
    () => ({ disponible: 'correcto', 'datos-de-prueba': 'probeta', proximamente: 'pendiente' } as const)[this.estado()],
  );
  protected readonly clases = computed(
    () =>
      ({
        disponible: 'border-mh-success text-mh-success',
        'datos-de-prueba': 'border-mh-warning text-mh-warning',
        proximamente: 'border-mh-border text-mh-text-muted',
      })[this.estado()],
  );
}
