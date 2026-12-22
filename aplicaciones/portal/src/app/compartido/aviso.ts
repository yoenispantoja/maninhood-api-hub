import { Component, computed, input } from '@angular/core';
import { Icono, type NombreIcono } from './icono';

const TIPOS: Record<'consejo' | 'aviso' | 'ejemplo', { icono: NombreIcono; marco: string; tono: string }> = {
  consejo: { icono: 'idea', marco: 'border-l-mh-primary', tono: 'text-mh-link' },
  aviso: { icono: 'advertencia', marco: 'border-l-mh-warning', tono: 'text-mh-warning' },
  ejemplo: { icono: 'terminal', marco: 'border-l-mh-info', tono: 'text-mh-info' },
};

/** Recuadro destacado de la documentación: consejo, aviso o ejemplo, con icono y título. */
@Component({
  selector: 'mh-aviso',
  imports: [Icono],
  host: { class: 'my-5 block' },
  template: `
    <div role="note" class="flex gap-3 rounded-mh-md border border-l-4 border-mh-border-subtle bg-mh-surface-muted p-4" [class]="estilo().marco">
      <mh-icono [nombre]="estilo().icono" [tamano]="20" [class]="'mt-0.5 ' + estilo().tono" />
      <div class="min-w-0 text-sm leading-relaxed text-mh-text">
        <p class="!mb-1 font-semibold !text-mh-text">{{ titulo() }}</p>
        <ng-content />
      </div>
    </div>
  `,
})
export class Aviso {
  readonly tipo = input<keyof typeof TIPOS>('consejo');
  readonly titulo = input.required<string>();
  protected readonly estilo = computed(() => TIPOS[this.tipo()]);
}
