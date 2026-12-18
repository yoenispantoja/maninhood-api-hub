import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EstadoServicio } from '../compartido/estado-servicio';
import { catalogo } from '../catalogo';

@Component({
  selector: 'mh-servicios',
  imports: [RouterLink, EstadoServicio],
  template: `
    <div class="contenedor py-12">
      <h1 class="text-3xl font-bold">Servicios</h1>
      <p class="mt-3 max-w-2xl text-mh-text-muted">Un servicio por dominio, parametrizable con filtros. Los marcados como «solo datos de prueba» funcionan, pero aún sirven datos ficticios mientras se aprueba la fuente.</p>

      <div class="mt-8 flex flex-wrap gap-4">
        <div class="min-w-64 flex-1">
          <label for="buscar" class="etiqueta">Buscar</label>
          <input id="buscar" type="search" class="campo" placeholder="Nombre o ruta, p. ej. divisas" (input)="texto.set($any($event.target).value)" />
        </div>
        <div>
          <label for="categoria" class="etiqueta">Categoría</label>
          <select id="categoria" class="campo" (change)="categoria.set($any($event.target).value)">
            <option value="">Todas</option>
            @for (c of categorias; track c) {
              <option [value]="c">{{ c }}</option>
            }
          </select>
        </div>
      </div>

      <div class="mt-8 overflow-x-auto">
        <table class="tabla">
          <caption class="sr-only">Catálogo de servicios</caption>
          <thead>
            <tr><th scope="col">Servicio</th><th scope="col">Ruta</th><th scope="col">Categoría</th><th scope="col">Estado</th><th scope="col"><span class="sr-only">Enlaces</span></th></tr>
          </thead>
          <tbody>
            @for (s of filtrados(); track s.slug) {
              <tr>
                <td><span class="font-medium">{{ s.nombre }}</span><p class="mt-1 text-mh-text-muted">{{ s.descripcion }}</p></td>
                <td class="whitespace-nowrap"><code>GET /v1/{{ s.slug }}</code></td>
                <td>{{ s.categoria }}</td>
                <td><mh-estado-servicio [estado]="s.estado" /></td>
                <td class="whitespace-nowrap">
                  @if (s.estado !== 'proximamente') {
                    <a [routerLink]="['/documentacion', s.slug]">Docs</a>
                    · <a [routerLink]="['/widgets/configurador', s.slug]">Widget</a>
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
  protected readonly texto = signal('');
  protected readonly categoria = signal('');
  protected readonly categorias = [...new Set(catalogo.map((s) => s.categoria))];
  protected readonly filtrados = computed(() => {
    const t = this.texto().trim().toLowerCase();
    return catalogo.filter(
      (s) => (!this.categoria() || s.categoria === this.categoria()) && (!t || s.nombre.toLowerCase().includes(t) || s.slug.includes(t)),
    );
  });
}
