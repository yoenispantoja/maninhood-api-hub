import { Component, computed, inject, input } from '@angular/core';
import { EspacioAnuncio } from '../compartido/espacio-anuncio';
import { BandaPromo } from '../compartido/promo';
import { AJUSTES_ANUNCIOS, estadoHueco } from '../nucleo/anuncios';
import { Router } from '@angular/router';
import { ServicioCatalogo } from '../catalogo';
import { CabeceraPagina } from '../compartido/cabecera-pagina';
import { TEMAS, VISTAS, aParametros, fichasPublicadas, filtrar, leerEstado, type EstadoGaleria } from '../compartido/galeria';
import { Icono } from '../compartido/icono';
import { Mosaico } from '../compartido/mosaico';
import { VistaWidget } from '../compartido/vista-widget';
import { CasosUso } from './galeria/casos';
import { PanelWidget } from './galeria/panel';

/** Galería: todos los widgets publicados, vivos, con filtros guardados en la URL. */
@Component({
  selector: 'mh-widgets',
  imports: [CabeceraPagina, Icono, Mosaico, VistaWidget, CasosUso, PanelWidget, EspacioAnuncio, BandaPromo],
  template: `
    <mh-cabecera-pagina sobretitulo="Componentes web" titulo="Galería de widgets" icono="modulos">
      Cada tarjeta está <strong>viva</strong>, con datos reales de la API. Elige una vista y un tema, abre la que te guste, ajústala y copia una
      sola línea en tu sitio.
    </mh-cabecera-pagina>

    <!-- Barra de filtros: queda bajo la cabecera fija mientras se recorre el mosaico. -->
    <div class="top-16 z-20 sm:sticky border-b border-mh-border-subtle bg-mh-background/95 backdrop-blur">
      <div class="contenedor flex flex-wrap items-center gap-x-5 gap-y-2 py-3">
        <label class="relative w-full sm:w-64">
          <span class="sr-only">Buscar widget por nombre</span>
          <mh-icono nombre="buscar" [tamano]="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mh-text-muted" />
          <input type="search" class="campo !rounded-full !pl-9" placeholder="Buscar widget…" [value]="estado().q" (input)="cambiar({ q: $any($event.target).value })" />
        </label>
        <div role="group" aria-label="Categoría" class="order-last flex w-full min-w-0 flex-wrap gap-1.5 py-1">
          @for (c of categorias(); track c) {
            <button type="button" class="chip" [attr.aria-pressed]="estado().categoria === c" (click)="cambiar({ categoria: c })">{{ c || 'Todos' }}</button>
          }
        </div>
        <div class="flex flex-wrap items-center gap-3 sm:ml-auto">
          <div role="group" aria-label="Vista" class="segmentos">
            @for (v of vistas; track v) { <button type="button" [attr.aria-pressed]="estado().vista === v" (click)="cambiar({ vista: v })">{{ v }}</button> }
          </div>
          <div role="group" aria-label="Tema de los widgets" class="segmentos">
            @for (t of temas; track t) {
              <button type="button" [attr.aria-pressed]="estado().tema === t" (click)="cambiar({ tema: t })">{{ t === 'automatico' ? 'auto' : t }}</button>
            }
          </div>
        </div>
      </div>
    </div>

    <div class="contenedor py-8">
      <p class="mb-4 text-sm text-mh-text-muted" role="status">{{ visibles().length }} de {{ fichas().length }} widgets</p>
      <ul class="grid grid-flow-row-dense auto-rows-[1px] items-start gap-x-5" [class]="columnas()">
        @for (f of visibles(); track f.id) {
          <li mhMosaico class="row-span-[320] min-w-0">
            <article class="group cursor-pointer rounded-mh-lg border border-mh-border-subtle bg-mh-surface-muted p-3 transition duration-300 hover:border-mh-primary hover:shadow-xl hover:shadow-mh-deep/10 motion-reduce:transition-none" (click)="pulsado($event, f.id)">
              <div class="mb-3 flex items-center gap-3 px-1">
                <span class="grid size-9 shrink-0 place-items-center rounded-full bg-mh-deep text-mh-mint"><mh-icono [nombre]="f.icono" [tamano]="18" /></span>
                <h2 class="min-w-0 flex-1 text-base font-bold">{{ f.titulo }}</h2>
                <button type="button" class="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-mh-border bg-mh-surface px-3 py-1.5 text-xs font-semibold group-hover:border-mh-primary group-hover:bg-mh-primary group-hover:text-mh-primary-foreground" [attr.aria-label]="'Personalizar y copiar ' + f.titulo">
                  Copiar <mh-icono nombre="diagonal" [tamano]="13" />
                </button>
              </div>
              <mh-vista-widget [tipo]="f.tipo" [tema]="estado().tema" [distribucion]="estado().vista" [atributos]="f.atributos" />
            </article>
          </li>
          <!-- Una pieza más del mosaico (a todo el ancho partiría las columnas y dejaría huecos); sin anuncios no existe. -->
          @if ($index === 5 && conAnuncios) {
            <li mhMosaico class="row-span-[130] min-w-0"><mh-espacio-anuncio hueco="galeria-filas" /></li>
          }
        } @empty {
          <li class="col-span-full row-span-[200] text-mh-text-muted">
            No hay widgets que coincidan. <button type="button" class="font-semibold text-mh-link underline" (click)="cambiar({ q: '', categoria: '' })">Quitar filtros</button>
          </li>
        }
      </ul>
    </div>

    <section aria-labelledby="como-funciona" class="border-y border-mh-border-subtle bg-mh-surface-muted">
      <div class="contenedor grid gap-6 py-10 lg:grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,1fr))] lg:items-start">
        <div>
          <h2 id="como-funciona" class="text-2xl font-bold">Tres pasos, sin frameworks</h2>
          <p class="mt-2 text-sm text-mh-text-muted">
            <a href="/ejemplos/widgets-html.html" target="_blank" rel="noopener">Ver un ejemplo en HTML plano</a>. Si tu sitio usa una política CSP o un CMS que bloquea scripts, permite el script y la API.
          </p>
        </div>
        @for (p of pasos; track p.titulo; let i = $index) {
          <div class="flex gap-3">
            <span class="grid size-9 shrink-0 place-items-center rounded-full border border-mh-primary font-bold text-mh-link">{{ i + 1 }}</span>
            <div>
              <h3 class="text-base font-semibold">{{ p.titulo }}</h3>
              <p class="mt-1 text-sm text-mh-text-muted">{{ p.texto }}</p>
            </div>
          </div>
        }
      </div>
    </section>

    <mh-casos-uso />

    <div class="contenedor py-12"><mh-promo tipo="clave" /></div>

    <mh-panel-widget [widgetId]="abierto()" [vista]="estado().vista" [tema]="estado().tema" (cerrado)="abierto() && cambiar({ widget: null })" />
  `,
})
export class Widgets {
  // Los parámetros de la URL llegan como entradas (withComponentInputBinding).
  readonly q = input<string>();
  readonly categoria = input<string>();
  readonly vista = input<string>();
  readonly tema = input<string>();
  readonly widget = input<string>();

  private readonly router = inject(Router);
  private readonly catalogo = inject(ServicioCatalogo);
  protected readonly vistas = VISTAS;
  protected readonly temas = TEMAS;
  protected readonly conAnuncios = estadoHueco(inject(AJUSTES_ANUNCIOS)) !== 'oculto';
  protected readonly estado = computed(() => leerEstado({ q: this.q(), categoria: this.categoria(), vista: this.vista(), tema: this.tema(), widget: this.widget() }));
  protected readonly fichas = computed(() => fichasPublicadas(this.catalogo.entradas()));
  protected readonly visibles = computed(() => filtrar(this.fichas(), this.estado().q, this.estado().categoria));
  protected readonly categorias = computed(() => ['', ...new Set(this.fichas().flatMap((f) => f.categorias))]);
  /** Un enlace a un widget sin publicar no abre su panel. */
  protected readonly abierto = computed(() => this.fichas().find((f) => f.id === this.estado().widget)?.id ?? null);
  /** El cintillo ocupa la fila entera; el resto, tantas columnas como quepan. */
  protected readonly columnas = computed(() => (this.estado().vista === 'cintillo' ? 'grid-cols-1' : 'grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))]'));

  protected readonly pasos = [
    { titulo: 'Pega el script', texto: 'Una sola vez: enseña al navegador qué es <mh-hub-widget>.' },
    { titulo: 'Pega la etiqueta', texto: 'Donde quieras cada widget, con sus atributos. Se puede repetir.' },
    { titulo: 'Listo', texto: 'El navegador la convierte en el widget. No hay nada que instalar ni programar.' },
  ];

  constructor() {
    this.catalogo.cargar();
  }

  protected cambiar(cambios: Partial<EstadoGaleria>): void {
    void this.router.navigate([], {
      queryParams: aParametros({ ...this.estado(), ...cambios }),
      // Abrir un panel deja historial (atrás lo cierra); filtrar no.
      replaceUrl: !cambios.widget,
      scroll: 'manual',
    });
  }

  /** Toda la tarjeta abre el panel, salvo los enlaces que lleva dentro el widget. */
  protected pulsado(evento: Event, id: string): void {
    if (evento.composedPath().some((n) => n instanceof HTMLAnchorElement)) return;
    this.cambiar({ widget: id });
  }
}
