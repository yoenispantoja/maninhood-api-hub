import { Directive, ElementRef, Injectable, OnDestroy, afterNextRender, inject, input, signal } from '@angular/core';

/** Preferencia de movimiento reducido del sistema. Toda animación en JS la consulta. */
@Injectable({ providedIn: 'root' })
export class PreferenciaMovimiento {
  readonly reducido = signal(false);

  constructor() {
    if (typeof matchMedia !== 'function') return;
    const consulta = matchMedia('(prefers-reduced-motion: reduce)');
    this.reducido.set(consulta.matches);
    consulta.addEventListener('change', (e) => this.reducido.set(e.matches));
  }
}

/** Observa una vez cuándo un elemento entra en pantalla. Sin IntersectionObserver (tests) lo da por visible. */
export function alEntrarEnPantalla(elemento: Element, accion: () => void, umbral = 0.15): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    accion();
    return () => undefined;
  }
  const observador = new IntersectionObserver(
    (entradas) => {
      if (entradas.some((e) => e.isIntersecting)) {
        observador.disconnect();
        accion();
      }
    },
    { threshold: umbral, rootMargin: '0px 0px -8% 0px' },
  );
  observador.observe(elemento);
  return () => observador.disconnect();
}

/**
 * Revela el elemento con un fundido y un leve desplazamiento al entrar en pantalla.
 * Con movimiento reducido el CSS lo deja visible desde el principio.
 */
@Directive({
  selector: '[mhRevelar]',
  host: { class: 'revelar', '[class.revelado]': 'visible()', '[style.--retardo]': 'retardo() + "ms"' },
})
export class Revelar implements OnDestroy {
  /** Retraso en ms para escalonar hermanos. */
  readonly retardo = input(0, { alias: 'mhRevelar', transform: (v: number | string) => Number(v) || 0 });
  protected readonly visible = signal(false);
  private cancelar: (() => void) | undefined;

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => {
      this.cancelar = alEntrarEnPantalla(el, () => this.visible.set(true));
    });
  }

  ngOnDestroy(): void {
    this.cancelar?.();
  }
}

/**
 * Paralaje sutil: desplaza el elemento una fracción del scroll (`factor`), solo mientras
 * está cerca de la parte superior de la página. No hace nada con movimiento reducido.
 */
@Directive({ selector: '[mhParalaje]', host: { class: 'will-change-transform' } })
export class Paralaje implements OnDestroy {
  readonly factor = input(0.2, { alias: 'mhParalaje', transform: (v: number | string) => Number(v) || 0 });
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly movimiento = inject(PreferenciaMovimiento);
  private marco = 0;
  private readonly alScroll = () => {
    if (this.marco) return;
    this.marco = requestAnimationFrame(() => {
      this.marco = 0;
      this.aplicar();
    });
  };

  constructor() {
    afterNextRender(() => {
      addEventListener('scroll', this.alScroll, { passive: true });
      this.aplicar();
    });
  }

  private aplicar(): void {
    const y = this.movimiento.reducido() ? 0 : Math.min(scrollY, 1400);
    this.el.style.transform = `translate3d(0, ${(y * this.factor()).toFixed(1)}px, 0)`;
  }

  ngOnDestroy(): void {
    removeEventListener('scroll', this.alScroll);
    cancelAnimationFrame(this.marco);
  }
}
