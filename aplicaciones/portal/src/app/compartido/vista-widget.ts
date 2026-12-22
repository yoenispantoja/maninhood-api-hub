import { Component, type ElementRef, effect, inject, input, viewChild } from '@angular/core';
import { ServicioClavePortal } from '../nucleo/clave-portal';
import { cargarWidgets } from './cargar-widgets';
import { widgetDe } from './galeria';

/**
 * Widget real del portal: el mismo script y la misma API que usa un integrador, con la clave
 * pública del portal. Widgets iguales comparten una petición (lo resuelve el cliente del
 * widget) y solo consultan al ser visibles. Sin clave o sin API se dice «no disponible»:
 * nunca se pintan datos de muestra.
 */
@Component({
  selector: 'mh-vista-widget',
  host: { class: 'block min-w-0' },
  template: `
    <!-- Alto mínimo: el widget llega después de pintar la página y no debe empujarla. -->
    <div #caja [style.min-height.px]="distribucion() === 'cintillo' ? 64 : 90"></div>
    @if (!clave.clave() && clave.lista()) {
      <p class="text-sm text-mh-text-muted" role="status">Vista no disponible: el portal no tiene clave pública configurada.</p>
    }
  `,
})
export class VistaWidget {
  readonly tipo = input.required<string>();
  readonly tema = input<string>('claro');
  readonly distribucion = input<string>('tarjeta');
  /** Filtros propios; sin ellos se usan los de la galería (así se comparte la petición). */
  readonly atributos = input<Record<string, string>>();
  protected readonly clave = inject(ServicioClavePortal);
  private readonly caja = viewChild.required<ElementRef<HTMLElement>>('caja');

  constructor() {
    effect(() => {
      const clave = this.clave.clave();
      const atributos: Record<string, string> = {
        tipo: this.tipo(),
        'clave-publica': clave ?? '',
        tema: this.tema(),
        distribucion: this.distribucion(),
        ...(this.atributos() ?? widgetDe(this.tipo())?.atributos),
      };
      const contenedor = this.caja().nativeElement;
      if (!clave) return contenedor.replaceChildren();
      void cargarWidgets().then(() => {
        // Se conserva el elemento y solo cambian sus atributos: sin parpadeo al cambiar de vista.
        let widget = contenedor.firstElementChild;
        const nuevo = !widget;
        widget ??= document.createElement('mh-hub-widget');
        for (const nombre of widget.getAttributeNames()) if (!(nombre in atributos) && nombre !== 'style') widget.removeAttribute(nombre);
        for (const [nombre, valor] of Object.entries(atributos)) widget.setAttribute(nombre, valor);
        if (nuevo) contenedor.append(widget);
      });
    });
  }
}
