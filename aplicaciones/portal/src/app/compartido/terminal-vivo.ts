import { Component, OnDestroy, afterNextRender, computed, inject, signal } from '@angular/core';
import { URL_API } from '../nucleo/configuracion';
import { ServicioClavePortal } from '../nucleo/clave-portal';
import { PreferenciaMovimiento } from './movimiento';

interface Linea {
  sangria: number;
  clave?: string;
  valor: string;
}

const RUTA = '/v1/hora?zonas=America/Havana';
const PETICION = `GET ${RUTA}`;

interface RespuestaHora {
  datos: { zona: string; fecha: string; hora: string; diaSemana: string }[];
  metadatos: { servicio: string; desactualizado: boolean };
}

/**
 * Tarjeta de código con aspecto «en vivo» para la portada: «teclea» una petición, revela la
 * respuesta línea a línea y mantiene la hora en marcha. Fecha y hora se calculan en el navegador
 * de una consulta REAL a /v1/hora con la clave pública del portal (una sola petición). Si la API no
 * responde se dice, sin inventar una respuesta.
 */
@Component({
  selector: 'mh-terminal-vivo',
  host: { class: 'block' },
  template: `
    <figure class="overflow-hidden rounded-mh-lg border border-white/15 bg-[#0A1715] text-sm shadow-2xl shadow-black/40">
      <figcaption class="flex items-center gap-2 border-b border-white/10 px-4 py-3 text-xs text-mh-deep-muted">
        <span class="size-2.5 rounded-full bg-white/25"></span><span class="size-2.5 rounded-full bg-white/25"></span><span class="size-2.5 rounded-full bg-mh-mint"></span>
        <span class="ml-3 font-mono">api-hub · respuesta real</span>
        <span class="ml-auto inline-flex items-center gap-1.5 rounded-full border border-mh-mint/40 px-2 py-0.5 text-mh-mint"><span class="size-1.5 rounded-full bg-mh-mint"></span>{{ estado() }}</span>
      </figcaption>
      <pre class="min-h-[22rem] overflow-x-auto p-5 font-mono leading-relaxed text-[#F0FDFA]"><code><span class="mb-3 block text-mh-mint">{{ escrito() }}@if (!completa()) {<span class="parpadeo">▍</span>}</span>@for (l of visibles(); track $index) {<span class="block" [style.paddingLeft.ch]="l.sangria * 2">@if (l.clave) {<span class="text-mh-mint">"{{ l.clave }}"</span>: }<span class="text-[#FCD34D]">{{ l.valor }}</span></span>}</code></pre>
    </figure>
    <p class="mt-2 text-xs text-mh-deep-muted">Respuesta recortada de una consulta real a la API, hecha al cargar esta página.</p>
  `,
})
export class TerminalVivo implements OnDestroy {
  private readonly movimiento = inject(PreferenciaMovimiento);
  protected readonly escrito = signal('');
  private readonly cuantas = signal(0);
  private readonly clave = inject(ServicioClavePortal);
  private readonly respuesta = signal<RespuestaHora | null | undefined>(undefined);
  protected readonly estado = signal('…');
  private temporizadores: ReturnType<typeof setInterval>[] = [];

  protected readonly completa = computed(() => this.escrito().length === PETICION.length);

  private readonly todas = computed<Linea[]>(() => {
    const r = this.respuesta();
    const d = r?.datos[0];
    if (!r || !d) return [{ sangria: 0, valor: r === undefined ? '// Consultando la API…' : '// La API no respondió ahora mismo.' }];
    return [
      { sangria: 0, valor: '{' },
      { sangria: 1, clave: 'exito', valor: 'true,' },
      { sangria: 1, clave: 'datos', valor: '[{' },
      { sangria: 2, clave: 'zona', valor: `"${d.zona}",` },
      { sangria: 2, clave: 'fecha', valor: `"${d.fecha}",` },
      { sangria: 2, clave: 'hora', valor: `"${d.hora}",` },
      { sangria: 2, clave: 'diaSemana', valor: `"${d.diaSemana}"` },
      { sangria: 1, valor: '}],' },
      { sangria: 1, clave: 'metadatos', valor: '{' },
      { sangria: 2, clave: 'servicio', valor: `"${r.metadatos.servicio}",` },
      { sangria: 2, clave: 'desactualizado', valor: String(r.metadatos.desactualizado) },
      { sangria: 1, valor: '}' },
      { sangria: 0, valor: '}' },
    ];
  });
  protected readonly visibles = computed(() => this.todas().slice(0, this.cuantas()));

  constructor() {
    afterNextRender(() => void this.iniciar());
  }

  /** Una sola petición real; la animación empieza cuando llega (o cuando se sabe que no habrá respuesta). */
  private async consultar(): Promise<void> {
    const clave = this.clave.clave();
    try {
      if (!clave) throw new Error('sin clave');
      const r = await fetch(`${URL_API}${RUTA}`, { headers: { 'X-API-Key': clave }, signal: AbortSignal.timeout(8000) });
      this.estado.set(`${r.status} ${r.ok ? 'OK' : ''}`.trim());
      this.respuesta.set(r.ok ? ((await r.json()) as RespuestaHora) : null);
    } catch {
      this.estado.set('sin respuesta');
      this.respuesta.set(null);
    }
  }

  private async iniciar(): Promise<void> {
    // En local la clave llega de un archivo: se espera a saber si existe antes de consultar.
    for (let i = 0; i < 30 && !this.clave.lista(); i++) await new Promise((r) => setTimeout(r, 100));
    await this.consultar();
    this.animar();
  }

  private animar(): void {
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
