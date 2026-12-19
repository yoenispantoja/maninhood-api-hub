import { Component, inject, signal } from '@angular/core';
import { CabeceraPagina } from '../compartido/cabecera-pagina';
import { EstadoServicio } from '../compartido/estado-servicio';
import { Icono, iconoDeServicio } from '../compartido/icono';
import { ServicioCatalogo } from '../catalogo';
import { ENTORNO, URL_API } from '../nucleo/configuracion';

interface EstadoApi {
  datos: { entorno: string; version: string; fecha: string };
}

@Component({
  selector: 'mh-estado',
  imports: [EstadoServicio, CabeceraPagina, Icono],
  template: `
    <mh-cabecera-pagina sobretitulo="Disponibilidad" titulo="Estado">Comprobación en vivo de la API y estado de cada servicio del catálogo.</mh-cabecera-pagina>
    <div class="contenedor py-12">
      <section class="tarjeta" aria-live="polite">
        <h2 class="flex items-center gap-2 font-semibold"><mh-icono nombre="pulso" [tamano]="20" class="text-mh-primary" />API</h2>
        @switch (api().tipo) {
          @case ('cargando') { <p class="mt-2 text-mh-text-muted">Comprobando…</p> }
          @case ('ok') {
            <p class="mt-2"><span class="text-mh-success" aria-hidden="true">●</span> Responde · entorno {{ api().datos?.entorno }} · versión {{ api().datos?.version }}</p>
            <p class="mt-1 text-sm text-mh-text-muted">Comprobado: {{ api().datos?.fecha?.slice(0, 19)?.replace('T', ' ') }} UTC.</p>
          }
          @case ('error') { <p class="mt-2"><span class="text-mh-error" aria-hidden="true">●</span> No responde en <code>{{ urlApi }}</code>. @if (!esStaging) { En local, ejecuta <code>npm run dev</code>. }</p> }
        }
      </section>
      <h2 class="mt-10 mb-4 text-xl font-semibold">Servicios</h2>
      <ul class="divide-y divide-mh-border-subtle overflow-hidden rounded-mh-lg border border-mh-border-subtle bg-mh-surface">
        @for (s of servicios(); track s.slug) {
          <li class="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-mh-surface-muted"><span class="flex items-center gap-3"><mh-icono [nombre]="iconos[s.slug] ?? 'modulos'" [tamano]="18" class="text-mh-primary" /><span>{{ s.nombre }} <code class="text-sm text-mh-text-muted">/v1/{{ s.slug }}</code></span></span><mh-estado-servicio [estado]="s.estado" /></li>
        }
      </ul>
      <p class="mt-4 text-sm text-mh-text-muted">La frescura de cada servicio se indica en <code>metadatos</code> de cada respuesta. Sin compromisos de disponibilidad (SLA) durante la beta.</p>
    </div>
  `,
})
export class Estado {
  protected readonly urlApi = URL_API;
  protected readonly esStaging = ENTORNO === 'staging';
  protected readonly iconos = iconoDeServicio;
  private readonly catalogo = inject(ServicioCatalogo);
  protected readonly servicios = this.catalogo.entradas;
  protected readonly api = signal<{ tipo: 'cargando' | 'ok' | 'error'; datos?: EstadoApi['datos'] }>({ tipo: 'cargando' });

  constructor() {
    this.catalogo.cargar();
    fetch(`${URL_API}/estado`, { signal: AbortSignal.timeout(5000) })
      .then((r) => (r.ok ? (r.json() as Promise<EstadoApi>) : Promise.reject(new Error())))
      .then((e) => this.api.set({ tipo: 'ok', datos: e.datos }))
      .catch(() => this.api.set({ tipo: 'error' }));
  }
}
