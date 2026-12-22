import { Directive, ElementRef, OnDestroy, afterNextRender, inject } from '@angular/core';

/**
 * Mosaico sin huecos sobre una rejilla de filas de 1 px: cada pieza ocupa tantas filas como
 * mide. Conserva el orden del documento (teclado y lectores) a diferencia de `columns`.
 */
@Directive({ selector: '[mhMosaico]' })
export class Mosaico implements OnDestroy {
  private observador: ResizeObserver | undefined;

  constructor() {
    const pieza = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => {
      const contenido = pieza.firstElementChild;
      if (typeof ResizeObserver === 'undefined' || !contenido) return;
      // 20 px de separación vertical, igual que entre columnas.
      this.observador = new ResizeObserver(() => (pieza.style.gridRow = `span ${Math.ceil(contenido.getBoundingClientRect().height) + 20}`));
      this.observador.observe(contenido);
    });
  }

  ngOnDestroy(): void {
    this.observador?.disconnect();
  }
}
