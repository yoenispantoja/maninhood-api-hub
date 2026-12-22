import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CabeceraPagina } from '../compartido/cabecera-pagina';
import { EstadoServicio } from '../compartido/estado-servicio';
import { Icono, iconoDeServicio } from '../compartido/icono';
import { ServicioCatalogo } from '../catalogo';

@Component({
  selector: 'mh-servicios',
  imports: [RouterLink, EstadoServicio, CabeceraPagina, Icono],
  template: `
    <mh-cabecera-pagina sobretitulo="Catálogo" titulo="Servicios">
      Un servicio por dominio, parametrizable con filtros. El estado de cada uno sale de su ficha: «disponible» sirve datos reales con su fuente indicada; «solo datos de prueba» sirve datos ficticios hasta que se apruebe la fuente.
    </mh-cabecera-pagina>
    <div class="contenedor py-10">
      <div class="flex flex-wrap gap-4">
        <div class="min-w-64 flex-1">
          <label for="buscar" class="etiqueta">Buscar</label>
          <input id="buscar" type="search" class="campo" placeholder="Nombre o ruta, p. ej. divisas" (input)="texto.set($any($event.target).value)" />
        </div>
        <div>
          <label for="categoria" class="etiqueta">Categoría</label>
          <select id="categoria" class="campo" (change)="categoria.set($any($event.target).value)">
            <option value="">Todas</option>
            @for (c of categorias(); track c) {
              <option [value]="c">{{ c }}</option>
            }
          </select>
        </div>
      </div>

      <div class="relative mt-8 overflow-x-auto rounded-mh-lg border border-mh-border-subtle bg-mh-surface px-5 py-2">
        <table class="tabla [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-mh-surface-muted">
          <caption class="sr-only">Catálogo de servicios</caption>
          <thead>
            <tr><th scope="col">Servicio</th><th scope="col">Ruta</th><th scope="col">Categoría</th><th scope="col">Estado</th><th scope="col"><span class="sr-only">Enlaces</span></th></tr>
          </thead>
          <tbody>
            @for (s of filtrados(); track s.slug) {
              <tr>
                <td class="py-4">
                  <div class="flex items-start gap-3">
                    <span class="inline-flex size-10 shrink-0 items-center justify-center rounded-mh-md bg-mh-surface-raised text-mh-primary"><mh-icono [nombre]="iconos[s.slug] ?? 'modulos'" [tamano]="20" /></span>
                    <div><span class="font-medium">{{ s.nombre }}</span><p class="mt-1 text-mh-text-muted">{{ s.descripcion }}</p></div>
                  </div>
                </td>
                <td class="whitespace-nowrap"><code>GET /v1/{{ s.slug }}</code></td>
                <td>{{ s.categoria }}</td>
                <td><mh-estado-servicio [estado]="s.estado" /></td>
                <td class="whitespace-nowrap">
                  @if (s.estado !== 'proximamente') {
                    <a [routerLink]="['/documentacion', s.slug]">Docs</a>
                    @if (s.widget !== false) {
                      · <a routerLink="/widgets" [queryParams]="{ widget: s.slug }">Widget</a>
                    }
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="5" class="py-8 text-center text-mh-text-muted">Ningún servicio coincide con la búsqueda.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class Servicios {
  protected readonly iconos = iconoDeServicio;
  protected readonly texto = signal('');
  protected readonly categoria = signal('');
  private readonly catalogo = inject(ServicioCatalogo);
  protected readonly categorias = computed(() => [...new Set(this.catalogo.entradas().map((s) => s.categoria))]);
  protected readonly filtrados = computed(() => {
    const t = this.texto().trim().toLowerCase();
    return this.catalogo.entradas().filter(
      (s) => (!this.categoria() || s.categoria === this.categoria()) && (!t || s.nombre.toLowerCase().includes(t) || s.slug.includes(t)),
    );
  });

  constructor() {
    this.catalogo.cargar();
  }
}
