import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CabeceraPagina } from '../compartido/cabecera-pagina';
import { EstadoServicio } from '../compartido/estado-servicio';
import { Icono, iconoDeServicio } from '../compartido/icono';
import { ServicioCatalogo } from '../catalogo';
import { Contador } from '../compartido/contador';
import { EspacioAnuncio } from '../compartido/espacio-anuncio';
import { fichasPublicadas } from '../compartido/galeria';
import { Revelar } from '../compartido/movimiento';
import { BandaPromo } from '../compartido/promo';
import { AJUSTES_ANUNCIOS, estadoHueco } from '../nucleo/anuncios';

@Component({
  selector: 'mh-servicios',
  imports: [RouterLink, EstadoServicio, CabeceraPagina, Icono, Contador, EspacioAnuncio, Revelar, BandaPromo],
  template: `
    <mh-cabecera-pagina sobretitulo="Catálogo" titulo="Servicios" icono="base">
      Elige qué datos necesitas y filtra a tu gusto. <strong>Disponible</strong> sirve datos reales con su fuente; <strong>próximamente</strong> todavía se está preparando.
    </mh-cabecera-pagina>
    <div class="contenedor py-8">
      <dl class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        @for (c of cifras(); track c.etiqueta) {
          <div class="flex items-center gap-4 rounded-mh-lg border border-mh-border-subtle bg-mh-surface-muted p-4">
            <span class="hidden size-12 shrink-0 place-items-center rounded-full bg-mh-deep text-mh-mint sm:grid"><mh-icono [nombre]="c.icono" [tamano]="22" /></span>
            <div class="flex min-w-0 flex-col-reverse">
              <dt class="text-xs text-mh-text-muted">{{ c.etiqueta }}</dt>
              <dd class="font-[family-name:var(--mh-font-display)] text-3xl font-extrabold text-mh-link"><mh-contador [valor]="c.valor" /></dd>
            </div>
          </div>
        }
      </dl>

      <div class="mt-8 flex flex-wrap items-end gap-4">
        <div class="min-w-0 flex-1 basis-64">
          <label for="buscar" class="etiqueta">Buscar</label>
          <input id="buscar" type="search" class="campo !rounded-full" placeholder="Nombre o ruta, p. ej. divisas" (input)="texto.set($any($event.target).value)" />
        </div>
        <div role="group" aria-label="Categoría" class="flex flex-wrap gap-1.5">
          @for (c of categorias(); track c) {
            <button type="button" class="chip" [attr.aria-pressed]="categoria() === c" (click)="categoria.set(c)">{{ c || 'Todas' }}</button>
          }
        </div>
      </div>
      <p class="sr-only" role="status">{{ filtrados().length }} servicios</p>

      <ul class="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        @for (s of filtrados(); track s.slug; let i = $index) {
          <li data-servicio class="tarjeta flex flex-col !p-5" [mhRevelar]="(i % 4) * 70">
            <div class="flex items-center gap-3">
              <span class="grid size-12 shrink-0 place-items-center rounded-mh-md bg-mh-surface-raised text-mh-primary"><mh-icono [nombre]="iconos[s.slug] ?? 'modulos'" [tamano]="24" /></span>
              <div class="min-w-0">
                <h2 class="text-lg font-semibold">{{ s.nombre }}</h2>
                <p class="text-xs text-mh-text-muted">{{ s.categoria }}</p>
              </div>
            </div>
            <p class="mt-3 flex-1 text-sm leading-relaxed text-mh-text-muted">{{ s.descripcion }}</p>
            <p class="mt-3 break-all font-mono text-xs text-mh-link">GET /v1/{{ s.slug }}</p>
            <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
              <mh-estado-servicio [estado]="s.estado" />
              @if (s.estado !== 'proximamente') {
                <span class="flex gap-4 text-sm font-medium">
                  <a [routerLink]="['/documentacion', s.slug]" class="inline-flex items-center gap-1.5" [attr.aria-label]="'Documentación de ' + s.nombre"><mh-icono nombre="libro" [tamano]="15" />Docs</a>
                  @if (s.widget !== false) {
                    <a routerLink="/widgets" [queryParams]="{ widget: s.slug }" class="inline-flex items-center gap-1.5" [attr.aria-label]="'Widget de ' + s.nombre"><mh-icono nombre="modulos" [tamano]="15" />Widget</a>
                  }
                </span>
              }
            </div>
          </li>
          @if (i === 5 && conAnuncios) {
            <li><mh-espacio-anuncio hueco="servicios-lista" formato="en-lista" /></li>
          }
        } @empty {
          <li class="col-span-full py-8 text-center text-mh-text-muted">Ningún servicio coincide con la búsqueda. 🔍</li>
        }
      </ul>

      <mh-promo class="mt-12" tipo="widget" />
    </div>
  `,
})
export class Servicios {
  protected readonly iconos = iconoDeServicio;
  protected readonly texto = signal('');
  protected readonly categoria = signal('');
  protected readonly conAnuncios = estadoHueco(inject(AJUSTES_ANUNCIOS)) !== 'oculto';
  private readonly catalogo = inject(ServicioCatalogo);
  /** Solo recuentos reales del catálogo. */
  protected readonly cifras = computed(() => {
    const entradas = this.catalogo.entradas();
    const publicados = entradas.filter((s) => s.estado === 'disponible');
    return [
      { valor: publicados.length, etiqueta: 'Servicios publicados', icono: 'correcto' as const },
      { valor: fichasPublicadas(entradas).filter((f) => f.id === f.tipo).length, etiqueta: 'Widgets listos', icono: 'modulos' as const },
      { valor: new Set(publicados.map((s) => s.categoria)).size, etiqueta: 'Categorías', icono: 'base' as const },
      { valor: entradas.filter((s) => s.estado === 'proximamente').length, etiqueta: 'En camino', icono: 'espera' as const },
    ];
  });
  protected readonly categorias = computed(() => ['', ...new Set(this.catalogo.entradas().map((s) => s.categoria))]);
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
