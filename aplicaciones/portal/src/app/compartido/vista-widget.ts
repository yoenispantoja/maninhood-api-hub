import { Component, type ElementRef, effect, inject, input, viewChild } from '@angular/core';
import { ServicioClavePortal } from '../nucleo/clave-portal';
import { cargarWidgets } from './cargar-widgets';

/** Filtros con los que el portal muestra cada widget: algo útil y pequeño, sin tocar el contrato. */
export const FILTROS_VISTA: Record<string, Record<string, string>> = {
  hora: { zonas: 'America/Havana,Europe/Madrid' },
  divisas: { base: 'USD' },
  efemerides: { cantidad: '5' },
};

/**
 * Widget real del portal: el mismo script y la misma API que usa un integrador, con la clave
 * pública del portal. Widgets iguales comparten una petición (lo resuelve el cliente del
 * widget) y solo consultan al ser visibles. Sin clave o sin API se dice «no disponible»:
 * nunca se pintan datos de muestra.
 */
@Component({
  selector: 'mh-vista-widget',
  template: `
    <div #caja></div>
    @if (!clave.clave() && clave.lista()) {
      <p class="text-sm text-mh-text-muted" role="status">Vista no disponible: el portal no tiene clave pública configurada.</p>
    }
  `,
})
export class VistaWidget {
  readonly tipo = input.required<string>();
  readonly tema = input<string>('claro');
  readonly distribucion = input<string>('tarjeta');
  protected readonly clave = inject(ServicioClavePortal);
  private readonly caja = viewChild.required<ElementRef<HTMLElement>>('caja');

  constructor() {
    effect(() => {
      const clave = this.clave.clave();
      const tipo = this.tipo();
      const tema = this.tema();
      const distribucion = this.distribucion();
      const contenedor = this.caja().nativeElement;
      if (!clave) return contenedor.replaceChildren();
      void cargarWidgets().then(() => {
        const widget = document.createElement('mh-hub-widget');
        const atributos = { tipo, 'clave-publica': clave, tema, distribucion, ...FILTROS_VISTA[tipo] };
        for (const [nombre, valor] of Object.entries(atributos)) widget.setAttribute(nombre, valor);
        contenedor.replaceChildren(widget);
      });
    });
  }
}
