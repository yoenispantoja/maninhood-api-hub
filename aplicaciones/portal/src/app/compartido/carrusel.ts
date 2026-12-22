import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, TemplateRef, computed, contentChild, effect, inject, input, signal, viewChild } from '@angular/core';
import { Icono } from './icono';
import { PreferenciaMovimiento } from './movimiento';

export interface Diapositiva {
  id: string;
  titulo: string;
}

/**
 * Carrusel accesible sin librerías: desplazamiento nativo con ajuste (vale el gesto táctil),
 * flechas del teclado, pausa, y avance automático que se detiene al apuntar o enfocar una
 * diapositiva y no existe con movimiento reducido. Solo anuncia los cambios cuando no avanza solo.
 */
@Component({
  selector: 'mh-carrusel',
  imports: [NgTemplateOutlet, Icono],
  host: { class: 'block min-w-0' },
  template: `
    <section aria-roledescription="carrusel" [attr.aria-label]="etiqueta()" (keydown)="tecla($event)">
      <div
        #pista
        tabindex="0"
        class="flex snap-x snap-mandatory overflow-x-auto rounded-mh-lg [scrollbar-width:none]"
        [attr.aria-live]="avanzando() ? 'off' : 'polite'"
        (scroll)="alDesplazar()"
        (pointerdown)="destino = null"
        (mouseenter)="encima.set(true)"
        (mouseleave)="encima.set(false)"
        (focusin)="enfocado.set(true)"
        (focusout)="enfocado.set(false)"
      >
        @for (d of elementos(); track d.id; let i = $index) {
          <div class="w-full shrink-0 snap-start" role="group" aria-roledescription="diapositiva" [attr.aria-label]="d.titulo + ', ' + (i + 1) + ' de ' + elementos().length" [attr.inert]="i === activo() ? null : ''">
            <ng-container [ngTemplateOutlet]="plantilla()" [ngTemplateOutletContext]="{ $implicit: d }" />
          </div>
        }
      </div>
      <div class="mt-4 flex flex-wrap items-center justify-center gap-3">
        <button type="button" data-accion="anterior" class="boton !size-10 !p-0" aria-label="Anterior" (click)="ir(activo() - 1)"><mh-icono nombre="izquierda" [tamano]="18" /></button>
        <p class="min-w-14 text-center text-sm tabular-nums text-mh-text-muted sm:hidden" aria-hidden="true">{{ activo() + 1 }} / {{ elementos().length }}</p>
        <ul class="hidden items-center gap-1 sm:flex">
          @for (d of elementos(); track d.id; let i = $index) {
            <li>
              <button type="button" class="group grid size-6 place-items-center" [attr.aria-label]="'Ver ' + d.titulo" [attr.aria-current]="i === activo() ? 'true' : null" (click)="ir(i)">
                <span class="block h-2 rounded-full transition-all motion-reduce:transition-none" [class]="i === activo() ? 'w-6 bg-mh-primary' : 'w-2 bg-mh-border group-hover:bg-mh-primary'"></span>
              </button>
            </li>
          }
        </ul>
        <button type="button" data-accion="siguiente" class="boton !size-10 !p-0" aria-label="Siguiente" (click)="ir(activo() + 1)"><mh-icono nombre="derecha" [tamano]="18" /></button>
        @if (!movimiento.reducido()) {
          <button type="button" data-accion="pausa" class="boton !size-10 !p-0" [attr.aria-label]="pausado() ? 'Reanudar el avance automático' : 'Pausar el avance automático'" (click)="pausado.set(!pausado())">
            <mh-icono [nombre]="pausado() ? 'reproducir' : 'pausa'" [tamano]="16" />
          </button>
        }
      </div>
    </section>
  `,
})
export class Carrusel {
  readonly etiqueta = input.required<string>();
  readonly elementos = input.required<readonly Diapositiva[]>();
  readonly intervalo = input(7000);
  protected readonly plantilla = contentChild.required<TemplateRef<{ $implicit: Diapositiva }>>(TemplateRef);
  private readonly pista = viewChild.required<ElementRef<HTMLElement>>('pista');
  protected readonly movimiento = inject(PreferenciaMovimiento);

  private readonly indice = signal(0);
  /** El catálogo puede encoger la lista al llegar de la API. */
  readonly activo = computed(() => Math.min(this.indice(), Math.max(this.elementos().length - 1, 0)));
  protected readonly pausado = signal(false);
  protected readonly encima = signal(false);
  protected readonly enfocado = signal(false);
  readonly avanzando = computed(() => !this.movimiento.reducido() && !this.pausado() && !this.encima() && !this.enfocado() && this.elementos().length > 1);
  /** Diapositiva hacia la que se está desplazando: mientras, los pasos intermedios no cuentan. */
  protected destino: number | null = null;

  constructor() {
    effect((alLimpiar) => {
      this.activo(); // cada cambio reinicia la cuenta
      if (!this.avanzando()) return;
      const reloj = setTimeout(() => {
        if (!document.hidden) this.ir(this.activo() + 1);
      }, this.intervalo());
      alLimpiar(() => clearTimeout(reloj));
    });
  }

  ir(i: number): void {
    const total = this.elementos().length;
    if (!total) return;
    const siguiente = (i + total) % total;
    this.indice.set(siguiente);
    const pista = this.pista().nativeElement;
    this.destino = siguiente;
    pista.scrollTo?.({ left: siguiente * pista.clientWidth, behavior: this.movimiento.reducido() ? 'auto' : 'smooth' });
  }

  protected alDesplazar(): void {
    const pista = this.pista().nativeElement;
    if (!pista.clientWidth) return;
    const i = Math.round(pista.scrollLeft / pista.clientWidth);
    if (this.destino !== null) {
      if (i === this.destino) this.destino = null;
      return;
    }
    this.indice.set(i);
  }

  protected tecla(e: KeyboardEvent): void {
    const destino = { ArrowLeft: this.activo() - 1, ArrowRight: this.activo() + 1, Home: 0, End: this.elementos().length - 1 }[e.key];
    if (destino === undefined) return;
    e.preventDefault();
    this.ir(destino);
  }
}
