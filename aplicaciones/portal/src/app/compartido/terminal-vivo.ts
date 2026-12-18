import { Component, OnDestroy, afterNextRender, computed, inject, signal } from '@angular/core';
import { PreferenciaMovimiento } from './movimiento';

interface Linea {
  sangria: number;
  clave?: string;
  valor: string;
}

const PETICION = 'GET /v1/hora?zonas=America/Havana';
const ZONA = 'America/Havana';

/**
 * Tarjeta de código con aspecto «en vivo» para la portada: «teclea» una petición, revela la
 * respuesta línea a línea y mantiene la hora en marcha. Fecha y hora se calculan en el navegador
 * con Intl para ilustrar la forma del contrato /v1/hora; no se consulta ninguna API.
 */
@Component({
  selector: 'mh-terminal-vivo',
  host: { class: 'block' },
  template: `
    <figure class="overflow-hidden rounded-mh-lg border border-white/15 bg-[#0A1715] text-sm shadow-2xl shadow-black/40">
      <figcaption class="flex items-center gap-2 border-b border-white/10 px-4 py-3 text-xs text-mh-deep-muted">
        <span class="size-2.5 rounded-full bg-white/25"></span><span class="size-2.5 rounded-full bg-white/25"></span><span class="size-2.5 rounded-full bg-mh-mint"></span>
        <span class="ml-3 font-mono">api-hub · ejemplo ilustrativo</span>
        <span class="ml-auto inline-flex items-center gap-1.5 rounded-full border border-mh-mint/40 px-2 py-0.5 text-mh-mint"><span class="size-1.5 rounded-full bg-mh-mint"></span>200 OK</span>
      </figcaption>
      <pre class="min-h-[22rem] overflow-x-auto p-5 font-mono leading-relaxed text-[#F0FDFA]"><code><span class="mb-3 block text-mh-mint">{{ escrito() }}@if (!completa()) {<span class="parpadeo">▍</span>}</span>@for (l of visibles(); track $index) {<span class="block" [style.paddingLeft.ch]="l.sangria * 2">@if (l.clave) {<span class="text-mh-mint">"{{ l.clave }}"</span>: }<span class="text-[#FCD34D]">{{ l.valor }}</span></span>}</code></pre>
    </figure>
    <p class="mt-2 text-xs text-mh-deep-muted">Respuesta recortada. La forma es la del contrato; la hora se calcula aquí, en tu navegador.</p>
  `,
})
export class TerminalVivo implements OnDestroy {
  private readonly movimiento = inject(PreferenciaMovimiento);
  protected readonly escrito = signal('');
  private readonly cuantas = signal(0);
  private readonly ahora = signal(new Date());
  private temporizadores: ReturnType<typeof setInterval>[] = [];

  protected readonly completa = computed(() => this.escrito().length === PETICION.length);

  private readonly todas = computed<Linea[]>(() => {
    const d = this.ahora();
    const fecha = d.toLocaleDateString('en-CA', { timeZone: ZONA });
    const hora = d.toLocaleTimeString('en-GB', { timeZone: ZONA });
    const dia = d.toLocaleDateString('es-ES', { timeZone: ZONA, weekday: 'long' });
    return [
      { sangria: 0, valor: '{' },
      { sangria: 1, clave: 'exito', valor: 'true,' },
      { sangria: 1, clave: 'datos', valor: '[{' },
      { sangria: 2, clave: 'zona', valor: `"${ZONA}",` },
      { sangria: 2, clave: 'fecha', valor: `"${fecha}",` },
      { sangria: 2, clave: 'hora', valor: `"${hora}",` },
      { sangria: 2, clave: 'diaSemana', valor: `"${dia}"` },
      { sangria: 1, valor: '}],' },
      { sangria: 1, clave: 'metadatos', valor: '{' },
      { sangria: 2, clave: 'servicio', valor: '"hora",' },
      { sangria: 2, clave: 'desactualizado', valor: 'false' },
      { sangria: 1, valor: '}' },
      { sangria: 0, valor: '}' },
    ];
  });
  protected readonly visibles = computed(() => this.todas().slice(0, this.cuantas()));

  constructor() {
    afterNextRender(() => this.iniciar());
  }

  private iniciar(): void {
    const reloj = setInterval(() => this.ahora.set(new Date()), 1000);
    this.temporizadores.push(reloj);
    if (this.movimiento.reducido()) {
      this.escrito.set(PETICION);
      this.cuantas.set(this.todas().length);
      return;
    }
    const tecleo = setInterval(() => {
      this.escrito.update((t) => PETICION.slice(0, t.length + 1));
      if (this.completa()) {
        clearInterval(tecleo);
        const revelado = setInterval(() => {
          this.cuantas.update((n) => n + 1);
          if (this.cuantas() >= this.todas().length) clearInterval(revelado);
        }, 130);
        this.temporizadores.push(revelado);
      }
    }, 38);
    this.temporizadores.push(tecleo);
  }

  ngOnDestroy(): void {
    this.temporizadores.forEach(clearInterval);
  }
}
