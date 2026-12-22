import { Component, type ElementRef, computed, effect, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BloqueCodigo } from '../../compartido/bloque-codigo';
import { COLOR_MARCA, PESTANAS, TEMAS, VISTAS, atributosElegidos, codigo, widgetDe, type Pestana, type TemaWidget, type Vista } from '../../compartido/galeria';
import { Icono } from '../../compartido/icono';
import { VistaWidget } from '../../compartido/vista-widget';
import { URL_API } from '../../nucleo/configuracion';

/**
 * Panel lateral de un widget. Es un <dialog> modal: el navegador aporta la trampa de foco,
 * el cierre con Escape, el fondo inerte y la devolución del foco al cerrar.
 */
@Component({
  selector: 'mh-panel-widget',
  imports: [RouterLink, BloqueCodigo, Icono, VistaWidget],
  template: `
    <dialog
      #dialogo
      class="panel-widget fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-3xl overflow-y-auto border-l border-mh-border bg-mh-background p-0 text-mh-text shadow-2xl"
      aria-labelledby="panel-titulo"
      (close)="cerrado.emit()"
      (click)="$event.target === dialogo && dialogo.close()"
    >
      @if (widget(); as w) {
        <header class="superficie-profunda sticky top-0 z-10 flex items-center gap-4 bg-mh-deep px-5 py-4 text-white sm:px-8">
          <mh-icono [nombre]="w.icono" [tamano]="26" class="text-mh-mint" />
          <div class="min-w-0 flex-1">
            <h2 id="panel-titulo" class="text-xl font-bold !text-white">{{ w.titulo }}</h2>
            <p class="truncate text-sm text-mh-deep-muted">{{ w.resumen }}</p>
          </div>
          <button type="button" class="grid size-10 shrink-0 place-items-center rounded-full border border-white/30 hover:border-mh-mint hover:text-mh-mint" (click)="dialogo.close()">
            <mh-icono nombre="cerrar" [tamano]="18" /><span class="sr-only">Cerrar</span>
          </button>
        </header>

        <div class="grid grid-cols-1 gap-7 px-5 py-6 sm:px-8">
          <section aria-label="Vista previa" class="rounded-mh-lg border border-mh-border-subtle bg-mh-surface-muted p-4 sm:p-7">
            <div class="mx-auto" [style.max-width]="movil() ? '360px' : '100%'">
              <mh-vista-widget [tipo]="w.tipo" [tema]="temaElegido()" [distribucion]="vistaElegida()" [atributos]="atributos()" />
            </div>
          </section>

          <form class="grid gap-4 sm:grid-cols-2" (submit)="$event.preventDefault()" aria-label="Opciones del widget">
            @for (o of w.opciones; track o.nombre) {
              <div>
                <label class="etiqueta" [for]="'op-' + o.nombre">{{ o.etiqueta }}</label>
                @if (o.valores; as valores) {
                  <select class="campo" [id]="'op-' + o.nombre" (change)="fijar(o.nombre, $any($event.target).value)">
                    @for (v of valores; track v[0]) { <option [value]="v[0]" [selected]="v[0] === valorDe(o.nombre)">{{ v[1] }}</option> }
                  </select>
                } @else {
                  <input class="campo" [id]="'op-' + o.nombre" [value]="valorDe(o.nombre)" [placeholder]="w.tipo === 'codigos-postales' ? '28004' : ''" maxlength="20" (change)="fijar(o.nombre, $any($event.target).value.trim())" />
                }
              </div>
            }
            <div>
              <label class="etiqueta" for="op-vista">Vista</label>
              <select id="op-vista" class="campo" (change)="vistaElegida.set($any($event.target).value)">
                @for (v of vistas; track v) { <option [value]="v" [selected]="v === vistaElegida()">{{ v }}</option> }
              </select>
            </div>
            <div>
              <label class="etiqueta" for="op-tema">Tema</label>
              <select id="op-tema" class="campo" (change)="temaElegido.set($any($event.target).value)">
                @for (t of temas; track t) { <option [value]="t" [selected]="t === temaElegido()">{{ t === 'automatico' ? 'automático' : t }}</option> }
              </select>
            </div>
            <div class="flex items-center gap-3">
              <input id="op-color" type="color" class="h-10 w-14 rounded-mh-sm border border-mh-border bg-mh-surface" [value]="color()" (change)="color.set($any($event.target).value)" />
              <label class="text-sm font-medium" for="op-color">Color de acento</label>
            </div>
            <label class="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" class="size-4 accent-mh-primary" [checked]="movil()" (change)="movil.set($any($event.target).checked)" /> Ver a ancho de móvil
            </label>
          </form>

          <section aria-label="Código para copiar">
            <div role="tablist" aria-label="Plataforma" class="flex gap-1 overflow-x-auto border-b border-mh-border-subtle" (keydown)="teclas($event)">
              @for (p of pestanas; track p.id) {
                <button type="button" role="tab" [id]="'tab-' + p.id" aria-controls="panel-codigo" [attr.aria-selected]="pestana() === p.id" [tabindex]="pestana() === p.id ? 0 : -1"
                  class="whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium" [class]="pestana() === p.id ? 'border-mh-primary text-mh-link' : 'border-transparent text-mh-text-muted hover:text-mh-text'"
                  (click)="pestana.set(p.id)">{{ p.texto }}</button>
              }
            </div>
            <div id="panel-codigo" role="tabpanel" [attr.aria-labelledby]="'tab-' + pestana()" class="grid grid-cols-1 gap-3 pt-4">
              <p class="text-sm text-mh-text-muted">{{ fragmento()?.ayuda }}</p>
              @for (b of fragmento()?.bloques; track b.titulo) { <mh-bloque-codigo [titulo]="b.titulo" [codigo]="b.codigo" /> }
            </div>
            <p class="mt-4 text-sm text-mh-text-muted">
              Cambia el marcador por tu clave pública, limitada a tus dominios. <a routerLink="/acceso">Consigue la tuya</a> o lee la
              <a [routerLink]="['/documentacion', w.tipo]">documentación del servicio</a>.
            </p>
          </section>
        </div>
      }
    </dialog>
  `,
})
export class PanelWidget {
  readonly widgetId = input<string | null>(null);
  readonly vista = input<Vista>('tarjeta');
  readonly tema = input<TemaWidget>('claro');
  readonly cerrado = output();

  protected readonly pestanas = PESTANAS;
  protected readonly vistas = VISTAS;
  protected readonly temas = TEMAS;
  protected readonly widget = computed(() => widgetDe(this.widgetId() ?? ''));
  /** Lo elegido en el panel parte de la galería y se olvida al cambiar de widget. */
  protected readonly vistaElegida = linkedSignal(() => this.vista());
  protected readonly temaElegido = linkedSignal(() => this.tema());
  protected readonly valores = linkedSignal<string | null, Record<string, string>>({ source: this.widgetId, computation: () => ({}) });
  protected readonly color = signal(COLOR_MARCA);
  protected readonly movil = signal(false);
  protected readonly pestana = signal<Pestana>('html');
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  protected readonly atributos = computed(() => {
    const w = this.widget();
    if (!w) return undefined;
    return { ...atributosElegidos(w, this.valores()), ...(this.color().toUpperCase() !== COLOR_MARCA && { color: this.color() }) };
  });

  protected readonly fragmento = computed(() => {
    const w = this.widget();
    return w && codigo(this.pestana(), w, { valores: this.valores(), vista: this.vistaElegida(), tema: this.temaElegido(), color: this.color() }, location.origin, URL_API);
  });

  constructor() {
    effect(() => {
      const dialogo = this.dialogo().nativeElement;
      if (this.widget() && !dialogo.open) dialogo.showModal?.();
      else if (!this.widget() && dialogo.open) dialogo.close();
    });
  }

  protected valorDe(nombre: string): string {
    return this.valores()[nombre] ?? this.widget()?.atributos[nombre] ?? '';
  }

  protected fijar(nombre: string, valor: string): void {
    this.valores.update((v) => ({ ...v, [nombre]: valor }));
  }

  /** Flechas, Inicio y Fin entre pestañas (patrón ARIA de pestañas). */
  protected teclas(evento: KeyboardEvent): void {
    const actual = PESTANAS.findIndex((p) => p.id === this.pestana());
    const destino = { ArrowRight: actual + 1, ArrowLeft: actual - 1, Home: 0, End: PESTANAS.length - 1 }[evento.key];
    if (destino === undefined) return;
    evento.preventDefault();
    const { id } = PESTANAS[(destino + PESTANAS.length) % PESTANAS.length] ?? PESTANAS[0];
    this.pestana.set(id);
    (evento.currentTarget as HTMLElement).querySelector<HTMLElement>(`#tab-${id}`)?.focus();
  }
}
