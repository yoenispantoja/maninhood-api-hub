import { Component, ElementRef, OnDestroy, afterNextRender, computed, inject, input, signal } from '@angular/core';
import { PreferenciaMovimiento, alEntrarEnPantalla } from './movimiento';

/**
 * Cifra que cuenta desde 0 al entrar en pantalla. El valor final siempre está en el DOM
 * para lectores de pantalla; con movimiento reducido se muestra directamente.
 */
@Component({
  selector: 'mh-contador',
  host: { class: 'tabular-nums' },
  template: `<span class="sr-only">{{ final() }}</span><span aria-hidden="true">{{ mostrado() }}</span>`,
})
export class Contador implements OnDestroy {
  readonly valor = input.required<number>();
  readonly decimales = input(0);
  readonly sufijo = input('');
  private readonly progreso = signal<number | null>(null);
  private readonly movimiento = inject(PreferenciaMovimiento);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private cancelar: (() => void) | undefined;
  private marco = 0;

  protected readonly final = computed(() => this.formatear(this.valor()));
  protected readonly mostrado = computed(() => {
    const p = this.progreso();
    // Antes de animar se muestra el valor final salvo que el movimiento esté permitido (evita saltos).
    return this.formatear(p === null ? (this.movimiento.reducido() ? this.valor() : 0) : this.valor() * p);
  });

  constructor() {
    afterNextRender(() => {
      this.cancelar = alEntrarEnPantalla(this.el, () => this.animar(), 0.4);
    });
  }

  private formatear(n: number): string {
    return n.toLocaleString('es-ES', { minimumFractionDigits: this.decimales(), maximumFractionDigits: this.decimales() }) + this.sufijo();
  }

  private animar(): void {
    if (this.movimiento.reducido()) {
      this.progreso.set(1);
      return;
    }
    const inicio = performance.now();
    const duracion = 1400;
    const paso = (ahora: number) => {
      const t = Math.min((ahora - inicio) / duracion, 1);
      this.progreso.set(1 - Math.pow(1 - t, 3));
      if (t < 1) this.marco = requestAnimationFrame(paso);
    };
    this.marco = requestAnimationFrame(paso);
  }

  ngOnDestroy(): void {
    this.cancelar?.();
    cancelAnimationFrame(this.marco);
  }
}
