import { CUSTOM_ELEMENTS_SCHEMA, Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Contador } from '../compartido/contador';
import { EstadoServicio } from '../compartido/estado-servicio';
import { FondoRed } from '../compartido/fondo-red';
import { Icono, iconoDeServicio } from '../compartido/icono';
import { Paralaje, Revelar } from '../compartido/movimiento';
import { TerminalVivo } from '../compartido/terminal-vivo';
import { cargarWidgets } from '../compartido/cargar-widgets';
import { catalogo } from '../catalogo';

@Component({
  selector: 'mh-inicio',
  imports: [RouterLink, Contador, EstadoServicio, FondoRed, Icono, Revelar, Paralaje, TerminalVivo],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <!-- Hero -->
    <section class="superficie-profunda relative isolate overflow-hidden bg-mh-deep text-white">
      <mh-fondo-red />
      <div class="contenedor relative grid items-center gap-14 pb-20 pt-32 md:min-h-[44rem] md:grid-cols-[1.05fr_1fr] md:pb-24 md:pt-36">
        <div class="min-w-0" [mhParalaje]="-0.06">
          <p class="inline-flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.18em] text-mh-mint before:h-px before:w-8 before:bg-current before:content-['']">ManinHood · APIs REST y widgets, en español</p>
          <h1 class="mt-6 text-4xl font-bold leading-[1.08] !text-white sm:text-5xl lg:text-6xl 2xl:text-7xl">
            Tú desarrollas.
            <span class="block !text-mh-mint">Nosotros proporcionamos los datos.</span>
          </h1>
          <p class="mt-6 max-w-xl text-lg leading-relaxed text-mh-deep-muted">
            Información cotidiana servida desde datos propios y precargados, con fuente y frescura en cada respuesta.
            Una clave, cuotas claras y la misma estructura en todos los servicios.
          </p>
          <div class="mt-9 flex flex-wrap gap-3">
            <a routerLink="/servicios" class="boton-menta">Explorar servicios <mh-icono nombre="diagonal" [tamano]="16" /></a>
            <a routerLink="/documentacion" class="boton-contorno">Leer la documentación <mh-icono nombre="diagonal" [tamano]="16" /></a>
          </div>
        </div>
        <mh-terminal-vivo class="min-w-0" />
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
          <h2 class="mt-3 text-3xl font-bold sm:text-4xl">Qué hay hoy y qué viene</h2>
        </div>
        <a routerLink="/servicios" class="inline-flex items-center gap-1.5 text-sm font-medium">Ver catálogo completo <mh-icono nombre="diagonal" [tamano]="16" /></a>
      </div>
      <ul class="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        @for (s of servicios; track s.slug; let i = $index) {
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

    <!-- Principios -->
    <section class="contenedor pb-20">
      <div class="grid gap-5 md:grid-cols-3">
        @for (p of principios; track p.titulo; let i = $index) {
          <div class="rounded-mh-lg border border-mh-border-subtle bg-mh-surface-muted p-7" [mhRevelar]="i * 100">
            <mh-icono [nombre]="p.icono" [tamano]="26" class="text-mh-primary" />
            <h3 class="mt-5 text-lg font-semibold">{{ p.titulo }}</h3>
            <p class="mt-2 text-sm leading-relaxed text-mh-text-muted">{{ p.texto }}@if (p.ruta) { <a [routerLink]="p.ruta">Ver widgets</a>.}</p>
          </div>
        }
      </div>
    </section>

    <!-- Cifras reales del proyecto -->
    <section class="superficie-profunda relative isolate overflow-hidden bg-mh-deep py-16 text-white" aria-label="Cifras del proyecto">
      <mh-fondo-red [suave]="true" />
      <div class="contenedor relative">
        <dl class="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          @for (c of cifras; track c.etiqueta; let i = $index) {
            <div class="flex flex-col-reverse border-l border-mh-mint/40 pl-5" [mhRevelar]="i * 90">
              <dt class="mt-2 text-sm text-mh-deep-muted">{{ c.etiqueta }}</dt>
              <dd class="font-[family-name:var(--mh-font-display)] text-5xl font-bold text-mh-mint">
                <mh-contador [valor]="c.valor" [decimales]="c.decimales ?? 0" [sufijo]="c.sufijo ?? ''" />
              </dd>
            </div>
          }
        </dl>
      </div>
    </section>

    <!-- Cómo funciona -->
    <section class="bg-mh-surface-muted py-20">
      <div class="contenedor">
        <div mhRevelar>
          <p class="sobretitulo">Cómo funciona</p>
          <h2 class="mt-3 max-w-xl text-3xl font-bold sm:text-4xl">De cero a datos en cuatro pasos</h2>
        </div>
        <ol class="mt-12 grid gap-8 md:grid-cols-2 lg:grid-cols-4">
          @for (p of pasos; track p.titulo; let i = $index) {
            <li class="relative" [mhRevelar]="i * 110">
              <span class="font-[family-name:var(--mh-font-display)] text-6xl font-bold leading-none text-mh-primary/25" aria-hidden="true">0{{ i + 1 }}</span>
              <div class="-mt-3 border-t-2 border-mh-primary pt-5">
                <h3 class="text-lg font-semibold"><span class="sr-only">Paso {{ i + 1 }}: </span>{{ p.titulo }}</h3>
                <p class="mt-2 text-sm leading-relaxed text-mh-text-muted">{{ p.texto }}</p>
              </div>
            </li>
          }
        </ol>
      </div>
    </section>

    <!-- Widgets en vivo (modo demostración) -->
    <section class="contenedor py-20">
      <div class="mb-10 flex flex-wrap items-end justify-between gap-4" mhRevelar>
        <div>
          <p class="sobretitulo">Widgets</p>
          <h2 class="mt-3 text-3xl font-bold sm:text-4xl">Una etiqueta y listo</h2>
          <p class="mt-3 max-w-xl text-mh-text-muted">Componentes web nativos, sin frameworks. Estas vistas usan datos de ejemplo.</p>
        </div>
        <a routerLink="/widgets" class="inline-flex items-center gap-1.5 text-sm font-medium">Ver widgets <mh-icono nombre="diagonal" [tamano]="16" /></a>
      </div>
      <div class="grid gap-6 md:grid-cols-3">
        @for (w of widgets; track w.tipo; let i = $index) {
          <div class="flex flex-col gap-3" [mhRevelar]="i * 100">
            <mh-hub-widget [attr.tipo]="w.tipo" demostracion></mh-hub-widget>
          </div>
        }
      </div>
    </section>

    <!-- Llamada final -->
    <section class="contenedor">
      <div class="superficie-profunda relative isolate overflow-hidden rounded-mh-lg bg-mh-deep px-8 py-16 text-center text-white md:px-16" mhRevelar>
        <mh-fondo-red />
        <div class="relative mx-auto max-w-2xl">
          <h2 class="text-3xl font-bold !text-white sm:text-4xl">Empieza a construir con <span class="!text-mh-mint">datos fiables</span></h2>
          <p class="mt-4 text-mh-deep-muted">La beta es privada y por invitación. Mientras tanto, la documentación y la consola de pruebas ya están disponibles.</p>
          <div class="mt-8 flex flex-wrap justify-center gap-3">
            <a routerLink="/acceso" class="boton-menta">Obtener clave API <mh-icono nombre="diagonal" [tamano]="16" /></a>
            <a routerLink="/consola" class="boton-contorno">Probar en la consola <mh-icono nombre="diagonal" [tamano]="16" /></a>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class Inicio {
  protected readonly servicios = catalogo;
  protected readonly iconos = iconoDeServicio;
  protected readonly pausada = signal(false);
  protected readonly tecnologias = ['TypeScript', 'Angular', 'Hono', 'Zod', 'OpenAPI 3.1', 'Web Components', 'Cloudflare Workers', 'ETag · 304', 'JSON en español'];
  protected readonly widgets = [{ tipo: 'hora' }, { tipo: 'divisas' }, { tipo: 'efemerides' }];

  protected readonly principios = [
    { icono: 'escudo' as const, titulo: 'Sin llamadas a terceros', texto: 'Tus peticiones nunca disparan consultas a proveedores: se sirven instantáneas validadas o cálculos locales.', ruta: '' },
    { icono: 'base' as const, titulo: 'Fuente y vigencia visibles', texto: 'Cada respuesta indica de dónde salen los datos, cuándo se actualizaron y si están desactualizados.', ruta: '' },
    { icono: 'modulos' as const, titulo: 'Widgets listos para incrustar', texto: 'Componentes web nativos con clave pública restringida a tus dominios. ', ruta: '/widgets' },
  ];

  /** Solo datos verificables del proyecto: nada de cifras de uso. El peso del widget es el de public/widgets/v1.js (≈4,2 KiB gzip). */
  protected readonly cifras: { valor: number; etiqueta: string; decimales?: number; sufijo?: string }[] = [
    { valor: catalogo.length, etiqueta: 'Servicios en el catálogo' },
    { valor: 3, etiqueta: 'Widgets listos para incrustar' },
    { valor: 4.2, decimales: 1, sufijo: ' KiB', etiqueta: 'Peso del script de widgets (gzip)' },
    { valor: 0, etiqueta: 'Llamadas a terceros por petición' },
  ];

  protected readonly pasos = [
    { titulo: 'Registra tu app', texto: 'Solicita acceso a la beta y da de alta tu aplicación con los dominios donde vivirá.' },
    { titulo: 'Obtén tu clave', texto: 'Una clave privada para tu servidor y otra pública, restringida a tus dominios, para widgets.' },
    { titulo: 'Consulta /v1', texto: 'Peticiones GET con la cabecera X-API-Key y la misma estructura en todos los servicios.' },
    { titulo: 'Incrusta el widget', texto: 'Un componente web nativo: añade una etiqueta y muestra los datos con su fuente.' },
  ];

  constructor() {
    void cargarWidgets();
  }
}
