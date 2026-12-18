import { Component, signal } from '@angular/core';
import { EstadoServicio } from '../compartido/estado-servicio';
import { catalogo } from '../catalogo';
import { URL_API } from '../nucleo/configuracion';

interface EstadoApi {
  datos: { entorno: string; version: string; fecha: string };
}

@Component({
  selector: 'mh-estado',
  imports: [EstadoServicio],
  template: `
    <div class="contenedor py-12">
      <h1 class="text-3xl font-bold">Estado</h1>
      <section class="mt-8 rounded-lg border border-mh-border bg-mh-surface p-6" aria-live="polite">
        <h2 class="font-semibold">API</h2>
        @switch (api().tipo) {
          @case ('cargando') { <p class="mt-2 text-mh-text-muted">Comprobando…</p> }
          @case ('ok') {
            <p class="mt-2"><span class="text-mh-success" aria-hidden="true">●</span> Responde · entorno {{ api().datos?.entorno }} · versión {{ api().datos?.version }}</p>
            <p class="mt-1 text-sm text-mh-text-muted">Comprobado: {{ api().datos?.fecha?.slice(0, 19)?.replace('T', ' ') }} UTC.</p>
          }
          @case ('error') { <p class="mt-2"><span class="text-mh-error" aria-hidden="true">●</span> No responde en <code>{{ urlApi }}</code>. En local, ejecuta <code>npm run dev</code>.</p> }
        }
      </section>
      <h2 class="mt-10 mb-4 text-xl font-semibold">Servicios</h2>
      <ul class="divide-y divide-mh-border border-y border-mh-border">
        @for (s of servicios; track s.slug) {
          <li class="flex items-center justify-between gap-4 py-3"><span>{{ s.nombre }} <code class="text-sm text-mh-text-muted">/v1/{{ s.slug }}</code></span><mh-estado-servicio [estado]="s.estado" /></li>
        }
      </ul>
      <p class="mt-4 text-sm text-mh-text-muted">La frescura de cada servicio se indica en <code>metadatos</code> de cada respuesta. Sin compromisos de disponibilidad (SLA) durante la beta.</p>
    </div>
  `,
})
export class Estado {
  protected readonly urlApi = URL_API;
  protected readonly servicios = catalogo;
  protected readonly api = signal<{ tipo: 'cargando' | 'ok' | 'error'; datos?: EstadoApi['datos'] }>({ tipo: 'cargando' });

  constructor() {
    fetch(`${URL_API}/estado`, { signal: AbortSignal.timeout(5000) })
      .then((r) => (r.ok ? (r.json() as Promise<EstadoApi>) : Promise.reject(new Error())))
      .then((e) => this.api.set({ tipo: 'ok', datos: e.datos }))
      .catch(() => this.api.set({ tipo: 'error' }));
  }
}
