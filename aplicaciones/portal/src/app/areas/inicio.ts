import { CUSTOM_ELEMENTS_SCHEMA, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Contador } from '../compartido/contador';
import { EstadoServicio } from '../compartido/estado-servicio';
import { FondoRed } from '../compartido/fondo-red';
import { Foto } from '../compartido/foto';
import { IlustracionHub } from '../compartido/ilustracion-hub';
import { IlustracionPaso } from '../compartido/ilustracion-paso';
import { Icono, iconoDeServicio } from '../compartido/icono';
import { Paralaje, Revelar } from '../compartido/movimiento';
import { TerminalVivo } from '../compartido/terminal-vivo';
import { cargarWidgets } from '../compartido/cargar-widgets';
import { VistaWidget } from '../compartido/vista-widget';
import { ServicioCatalogo } from '../catalogo';
import { Burbuja } from '../compartido/burbuja';
import { Carrusel, type Diapositiva } from '../compartido/carrusel';
import { EspacioAnuncio } from '../compartido/espacio-anuncio';
import { fichasPublicadas, type Ficha } from '../compartido/galeria';
import { BandaPromo } from '../compartido/promo';

@Component({
  selector: 'mh-inicio',
  imports: [RouterLink, Contador, EstadoServicio, FondoRed, Foto, IlustracionHub, IlustracionPaso, Icono, Revelar, Paralaje, TerminalVivo, VistaWidget, Burbuja, Carrusel, EspacioAnuncio, BandaPromo],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <!-- Hero: fotografía en tono verde bajo una capa oscura, red de nodos e ilustración isométrica -->
    <section class="superficie-profunda relative isolate overflow-hidden bg-mh-deep text-white">
      <div class="absolute inset-0 -z-10" aria-hidden="true">
        <mh-foto base="hero-escritorio" [anchos]="[1200, 1800, 2400]" [ancho]="2400" [alto]="1350" sizes="100vw" [prioridad]="true" clase="size-full object-cover opacity-30 grayscale" />
        <div class="absolute inset-0 bg-linear-to-r from-mh-deep via-mh-deep/85 to-mh-deep/50"></div>
        <div class="absolute inset-x-0 bottom-0 h-40 bg-linear-to-t from-mh-deep to-transparent"></div>
      </div>
      <mh-fondo-red />
      <div class="contenedor relative grid items-center gap-10 pb-20 pt-32 md:min-h-[46rem] lg:grid-cols-[1fr_1fr] lg:gap-6 lg:pb-24 lg:pt-36 2xl:grid-cols-[1.1fr_1fr]">
        <div class="min-w-0" [mhParalaje]="-0.06">
          <p class="inline-flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.18em] text-mh-mint before:h-px before:w-8 before:bg-current before:content-['']">ManinHood · APIs REST y widgets, en español</p>
          <h1 class="mt-6 text-[2.6rem] font-extrabold leading-[1.02] !text-white sm:text-6xl lg:text-[4.25rem] 2xl:text-[5.25rem]">
            Tú desarrollas.
            <span class="block !text-mh-mint">Nosotros proporcionamos los datos.</span>
          </h1>
          <p class="mt-7 max-w-xl text-lg leading-relaxed text-mh-deep-muted">
            Información cotidiana servida desde datos propios y precargados, con fuente y frescura en cada respuesta.
            Una clave, cuotas claras y la misma estructura en todos los servicios.
          </p>
          <div class="mt-9 flex flex-wrap gap-3">
            <a routerLink="/servicios" class="boton-menta">Explorar servicios <mh-icono nombre="diagonal" [tamano]="16" /></a>
            <a routerLink="/documentacion" class="boton-contorno">Leer la documentación <mh-icono nombre="diagonal" [tamano]="16" /></a>
          </div>
        </div>
        <div class="min-w-0 lg:-mr-6" [mhParalaje]="0.05">
          <div class="relative">
            <mh-ilustracion-hub class="mx-auto max-w-[620px]" />
            <!-- Acentos decorativos que se mueven a distinta velocidad al hacer scroll. -->
            @for (a of acentos; track a.icono) {
              <span aria-hidden="true" class="absolute hidden lg:block" [class]="a.posicion" [mhParalaje]="a.factor">
                <span class="grid size-14 place-items-center rounded-2xl border border-mh-mint/30 bg-mh-deep-raised/80 text-mh-mint shadow-xl shadow-black/30 backdrop-blur"><mh-icono [nombre]="a.icono" [tamano]="26" /></span>
              </span>
            }
          </div>
        </div>
      </div>
    </section>

    <!-- Cinta de pila técnica -->
    <section class="superficie-profunda border-y border-white/10 bg-mh-deep-raised text-white" aria-label="Pila técnica" [class.cinta-pausada]="pausada()">
      <div class="contenedor flex items-center gap-6 py-4">
        <p class="hidden shrink-0 text-xs font-semibold uppercase tracking-[0.18em] text-mh-deep-muted sm:block">Pila técnica</p>
        <div class="relative min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)] motion-reduce:[mask-image:none]">
          <div class="cinta-pista flex w-max gap-10 motion-reduce:w-auto motion-reduce:flex-wrap">
            @for (t of tecnologias; track t) {
              <span class="whitespace-nowrap font-mono text-sm text-white/85">{{ t }}</span>
            }
            @for (t of tecnologias; track t) {
              <span class="whitespace-nowrap font-mono text-sm text-white/85 motion-reduce:hidden" aria-hidden="true">{{ t }}</span>
            }
          </div>
        </div>
        <button
          type="button"
          class="inline-flex shrink-0 items-center gap-2 rounded-full border border-white/30 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:border-mh-mint hover:text-mh-mint motion-reduce:hidden"
          [attr.aria-pressed]="pausada()"
          (click)="pausada.set(!pausada())"
        >
          <mh-icono [nombre]="pausada() ? 'reproducir' : 'pausa'" [tamano]="14" />
          {{ pausada() ? 'Reanudar' : 'Pausar' }}<span class="sr-only"> la cinta de tecnologías</span>
        </button>
      </div>
    </section>

    <!-- Servicios -->
    <section class="contenedor py-20">
      <div class="mb-10 flex flex-wrap items-end justify-between gap-4" mhRevelar>
        <div>
          <p class="sobretitulo">Catálogo</p>
          <h2 class="mt-3 text-3xl font-bold sm:text-4xl">Qué hay hoy y qué viene <span aria-hidden="true">👀</span></h2>
        </div>
        <a routerLink="/servicios" class="inline-flex items-center gap-1.5 text-sm font-medium">Ver catálogo completo <mh-icono nombre="diagonal" [tamano]="16" /></a>
      </div>
      <ul class="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        @for (s of servicios(); track s.slug; let i = $index) {
          <li class="tarjeta flex flex-col" [class.opacity-80]="s.estado === 'proximamente'" [mhRevelar]="(i % 4) * 80">
            <span class="mb-5 inline-flex size-11 items-center justify-center rounded-mh-md bg-mh-surface-raised text-mh-primary">
              <mh-icono [nombre]="iconos[s.slug] ?? 'modulos'" [tamano]="22" />
            </span>
            <h3 class="text-lg font-semibold">{{ s.nombre }}</h3>
            <p class="mt-2 flex-1 text-sm leading-relaxed text-mh-text-muted">{{ s.descripcion }}</p>
            <div class="mt-5 flex items-center justify-between gap-2">
              <mh-estado-servicio [estado]="s.estado" />
              @if (s.estado !== 'proximamente') {
                <a [routerLink]="['/documentacion', s.slug]" class="inline-flex items-center after:absolute after:inset-0 after:rounded-mh-lg after:content-[''] hover:no-underline" [attr.aria-label]="'Documentación de ' + s.nombre">
                  <mh-icono nombre="diagonal" [tamano]="20" />
                </a>
              }
            </div>
          </li>
        }
      </ul>
    </section>

    <div class="contenedor pb-12 empty:hidden"><mh-espacio-anuncio hueco="inicio-medio" /></div>

    <!-- Contrato común: tarjeta en vivo + principios -->
    <section class="bg-mh-surface-muted py-20">
      <div class="contenedor grid items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
        <div class="superficie-profunda min-w-0 rounded-mh-lg bg-mh-deep p-5 sm:p-8" mhRevelar>
          <mh-terminal-vivo />
        </div>
        <div>
          <div mhRevelar>
            <p class="sobretitulo">Un contrato</p>
            <h2 class="mt-3 text-3xl font-bold sm:text-4xl">La misma respuesta en todos los servicios</h2>
          </div>
          <ul class="mt-8 space-y-6">
            @for (p of principios; track p.titulo; let i = $index) {
              <li class="flex gap-4" [mhRevelar]="i * 100">
                <span class="inline-flex size-11 shrink-0 items-center justify-center rounded-mh-md bg-mh-surface-raised text-mh-primary"><mh-icono [nombre]="p.icono" [tamano]="22" /></span>
                <div>
                  <h3 class="text-lg font-semibold">{{ p.titulo }}</h3>
                  <p class="mt-1 text-sm leading-relaxed text-mh-text-muted">{{ p.texto }}@if (p.ruta) { <a [routerLink]="p.ruta">Ver widgets</a>.}</p>
                </div>
              </li>
            }
          </ul>
        </div>
      </div>
    </section>

    <!-- Cifras reales del proyecto sobre fotografía -->
    <section class="superficie-profunda relative isolate overflow-hidden bg-mh-deep py-20 text-white" aria-label="Cifras del proyecto">
      <div class="absolute inset-0 -z-10" aria-hidden="true">
        <mh-foto base="centro-de-datos" [anchos]="[800, 1200, 1600]" [ancho]="1600" [alto]="900" sizes="100vw" clase="size-full object-cover opacity-25 grayscale" />
        <div class="absolute inset-0 bg-mh-deep/80"></div>
      </div>
      <div class="contenedor relative">
        <p class="sobretitulo !text-mh-mint" mhRevelar>Sin letra pequeña</p>
        <h2 class="mt-3 max-w-2xl text-3xl font-bold !text-white sm:text-4xl" mhRevelar>Datos propios, servidos desde instantáneas validadas</h2>
        <dl class="mt-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          @for (c of cifras(); track c.etiqueta; let i = $index) {
            <div class="flex flex-col-reverse border-l border-mh-mint/40 pl-5" [mhRevelar]="i * 90">
              <dt class="mt-2 text-sm text-mh-deep-muted">{{ c.etiqueta }}</dt>
              <dd class="font-[family-name:var(--mh-font-display)] text-5xl font-extrabold tracking-tight text-mh-mint">
                <mh-contador [valor]="c.valor" [decimales]="c.decimales ?? 0" [sufijo]="c.sufijo ?? ''" />
              </dd>
            </div>
          }
        </dl>
      </div>
    </section>

    <!-- Cómo funciona -->
    <section class="py-20">
      <div class="contenedor">
        <div mhRevelar>
          <p class="sobretitulo">Cómo funciona</p>
          <h2 class="mt-3 max-w-xl text-3xl font-bold sm:text-4xl">De cero a datos en cuatro pasos</h2>
        </div>
        <ol class="mt-12 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
          @for (p of pasos; track p.titulo; let i = $index) {
            <li class="tarjeta flex flex-col !p-5" [mhRevelar]="i * 110">
              <mh-ilustracion-paso [paso]="p.n" />
              <div class="mt-5 flex items-baseline gap-3">
                <span class="font-[family-name:var(--mh-font-display)] text-3xl font-extrabold leading-none tracking-tight text-mh-primary" aria-hidden="true">0{{ p.n }}</span>
                <h3 class="text-lg font-semibold"><span class="sr-only">Paso {{ p.n }}: </span>{{ p.titulo }}</h3>
              </div>
              <p class="mt-2 text-sm leading-relaxed text-mh-text-muted">{{ p.texto }}</p>
            </li>
          }
        </ol>
        <mh-burbuja class="mx-auto mt-8 max-w-2xl" icono="idea">¿Solo quieres mostrar datos en tu web? Sáltate el código: con la clave pública, el paso 4 es pegar una etiqueta.</mh-burbuja>
      </div>
    </section>

    <div class="contenedor pb-20"><mh-promo tipo="widget" /></div>

    <!-- Widgets en vivo (datos reales de la API, con la clave pública del portal) junto a una fotografía -->
    <section class="bg-mh-surface-muted py-20">
      <div class="contenedor grid items-stretch gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <figure class="relative hidden min-h-[28rem] overflow-hidden rounded-mh-lg lg:block" mhRevelar>
          <mh-foto base="habana-calle" [anchos]="[640, 960, 1280]" [ancho]="1280" [alto]="1600" sizes="(min-width: 1024px) 40vw, 100vw" alt="Calle empedrada de La Habana Vieja con fachadas de colores al atardecer" />
          <figcaption class="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/75 to-transparent p-5 text-sm text-white">
            <span class="inline-flex items-center gap-2 font-mono text-xs text-mh-mint"><mh-icono nombre="globo" [tamano]="14" />America/Havana</span>
            <span class="mt-1 block">Pensado para quienes construyen en español.</span>
          </figcaption>
        </figure>
        <div class="min-w-0">
          <div class="mb-8 flex flex-wrap items-end justify-between gap-4" mhRevelar>
            <div>
              <p class="sobretitulo">Widgets</p>
              <h2 class="mt-3 text-3xl font-bold sm:text-4xl">Una etiqueta y listo</h2>
              <p class="mt-3 max-w-xl text-mh-text-muted">Componentes web nativos, sin frameworks. Estas vistas consultan la API de verdad, con la clave pública del portal.</p>
            </div>
            <a routerLink="/widgets" class="inline-flex items-center gap-1.5 text-sm font-medium">Ver widgets <mh-icono nombre="diagonal" [tamano]="16" /></a>
          </div>
          <mh-carrusel etiqueta="Widgets en vivo" [elementos]="diapositivas()">
            <ng-template let-d>
              <div class="flex h-full flex-col gap-4 rounded-mh-lg border border-mh-border-subtle bg-mh-surface p-5">
                <div class="flex items-center gap-3">
                  <span class="grid size-11 shrink-0 place-items-center rounded-full bg-mh-deep text-mh-mint"><mh-icono [nombre]="d.icono" [tamano]="22" /></span>
                  <div class="min-w-0">
                    <h3 class="text-lg font-semibold">{{ d.titulo }}</h3>
                    <p class="text-sm text-mh-text-muted">{{ d.resumen }}</p>
                  </div>
                </div>
                <mh-vista-widget [tipo]="d.id" />
                <a class="boton-principal mt-auto self-start" routerLink="/widgets" [queryParams]="{ widget: d.id }">Quiero este widget <mh-icono nombre="diagonal" [tamano]="16" /></a>
              </div>
            </ng-template>
          </mh-carrusel>
        </div>
      </div>
    </section>

    <div class="contenedor pt-12 empty:hidden"><mh-espacio-anuncio hueco="inicio-final" /></div>

    <!-- Llamada final -->
    <div class="contenedor mt-20"><mh-promo tipo="clave" mhRevelar /></div>
  `,
})
export class Inicio {
  private readonly catalogo = inject(ServicioCatalogo);
  protected readonly servicios = this.catalogo.entradas;
  protected readonly iconos = iconoDeServicio;
  protected readonly pausada = signal(false);
  protected readonly tecnologias = ['TypeScript', 'Angular', 'Hono', 'Zod', 'OpenAPI 3.1', 'Web Components', 'Cloudflare Workers', 'ETag · 304', 'JSON en español'];
  /** Widgets publicados según el catálogo: son las diapositivas del carrusel. */
  private readonly fichas = computed(() => fichasPublicadas(this.catalogo.entradas()));
  protected readonly diapositivas = computed<(Diapositiva & Ficha)[]>(() => this.fichas().map((f) => ({ ...f, id: f.tipo })));
  protected readonly acentos = [
    { icono: 'divisas' as const, factor: -0.12, posicion: 'left-0 top-6' },
    { icono: 'nube' as const, factor: -0.22, posicion: 'right-6 top-0' },
    { icono: 'periodico' as const, factor: -0.08, posicion: 'bottom-2 right-0' },
  ];

  protected readonly principios = [
    { icono: 'escudo' as const, titulo: 'Sin llamadas a terceros', texto: 'Tus peticiones nunca disparan consultas a proveedores: se sirven instantáneas validadas o cálculos locales.', ruta: '' },
    { icono: 'base' as const, titulo: 'Fuente y vigencia visibles', texto: 'Cada respuesta indica de dónde salen los datos, cuándo se actualizaron y si están desactualizados.', ruta: '' },
    { icono: 'modulos' as const, titulo: 'Widgets listos para incrustar', texto: 'Componentes web nativos con clave pública restringida a tus dominios. ', ruta: '/widgets' },
  ];

  /** Solo datos verificables: salen del catálogo, nada de cifras de uso. */
  protected readonly cifras = computed<{ valor: number; etiqueta: string; decimales?: number; sufijo?: string }[]>(() => {
    const publicados = this.servicios().filter((s) => s.estado === 'disponible');
    return [
      { valor: publicados.length, etiqueta: 'Servicios publicados' },
      { valor: this.fichas().length, etiqueta: 'Widgets listos para incrustar' },
      { valor: new Set(publicados.map((s) => s.categoria)).size, etiqueta: 'Categorías de datos' },
      { valor: 0, etiqueta: 'Llamadas a terceros por petición' },
    ];
  });

  protected readonly pasos = [
    { n: 1 as const, titulo: 'Registra tu app', texto: 'Solicita acceso a la beta y da de alta tu aplicación con los dominios donde vivirá.' },
    { n: 2 as const, titulo: 'Obtén tu clave', texto: 'Una clave privada para tu servidor y otra pública, restringida a tus dominios, para widgets.' },
    { n: 3 as const, titulo: 'Consulta /v1', texto: 'Peticiones GET con la cabecera X-API-Key y la misma estructura en todos los servicios.' },
    { n: 4 as const, titulo: 'Incrusta el widget', texto: 'Un componente web nativo: añade una etiqueta y muestra los datos con su fuente.' },
  ];

  constructor() {
    this.catalogo.cargar();
    void cargarWidgets();
  }
}
