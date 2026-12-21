import { CUSTOM_ELEMENTS_SCHEMA, Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BloqueCodigo } from '../compartido/bloque-codigo';
import { CabeceraPagina } from '../compartido/cabecera-pagina';
import { Icono } from '../compartido/icono';
import { Revelar } from '../compartido/movimiento';
import { cargarWidgets } from '../compartido/cargar-widgets';
import { VistaWidget } from '../compartido/vista-widget';

type Marco = 'html' | 'wordpress' | 'angular' | 'react';

/** Variantes que se muestran de cada widget, todas con datos reales de la API. */
const variantes = [
  { nombre: 'Tarjeta · claro', atributos: { tema: 'claro', distribucion: 'tarjeta' } },
  { nombre: 'Tarjeta · oscuro', atributos: { tema: 'oscuro', distribucion: 'tarjeta' } },
  { nombre: 'Compacto', atributos: { tema: 'claro', distribucion: 'compacto' } },
  { nombre: 'Cintillo', atributos: { tema: 'claro', distribucion: 'cintillo' } },
] as const;

/** Galería viva: cada widget se dibuja de verdad con el mismo script que usa quien lo integra. */
@Component({
  selector: 'mh-widgets',
  imports: [RouterLink, BloqueCodigo, CabeceraPagina, Icono, Revelar, VistaWidget],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <mh-cabecera-pagina sobretitulo="Componentes web" titulo="Widgets">
      Piezas listas para pegar en cualquier página, sin frameworks. Más abajo las ves funcionando de verdad, en varios tamaños y temas,
      con datos reales. En tu sitio usarán una clave pública limitada a tus dominios y un enlace discreto a la página de fuentes.
    </mh-cabecera-pagina>

    <div class="contenedor py-12">
      <section aria-labelledby="como-funciona">
        <h2 id="como-funciona" class="text-2xl font-semibold">¿Cómo reconoce el navegador nuestra etiqueta?</h2>
        <ol class="mt-6 grid gap-5 md:grid-cols-3">
          <li class="tarjeta">
            <span class="text-xs font-semibold uppercase tracking-[0.18em] text-mh-link">Paso 1</span>
            <h3 class="mt-2 text-base font-semibold">Pega una línea, una sola vez</h3>
            <p class="mt-2 text-sm leading-relaxed text-mh-text-muted">El <code>&lt;script src=".../widgets/v1.js"&gt;</code> registra nuestras etiquetas en el navegador: le enseña qué es <code>&lt;mh-hub-widget&gt;</code>.</p>
          </li>
          <li class="tarjeta">
            <span class="text-xs font-semibold uppercase tracking-[0.18em] text-mh-link">Paso 2</span>
            <h3 class="mt-2 text-base font-semibold">Pega la etiqueta donde la quieras</h3>
            <p class="mt-2 text-sm leading-relaxed text-mh-text-muted">Por ejemplo <code>&lt;mh-hub-widget tipo="hora"&gt;</code>. Puedes repetirla las veces que quieras en la misma página.</p>
          </li>
          <li class="tarjeta">
            <span class="text-xs font-semibold uppercase tracking-[0.18em] text-mh-link">Paso 3</span>
            <h3 class="mt-2 text-base font-semibold">Listo</h3>
            <p class="mt-2 text-sm leading-relaxed text-mh-text-muted">El navegador convierte la etiqueta en el widget. No hay que instalar nada más ni programar.</p>
          </li>
        </ol>
        <p class="mt-4 text-sm text-mh-text-muted">
          ¿Quieres comprobarlo? <a href="/ejemplos/widgets-html.html" target="_blank" rel="noopener">Abre este ejemplo en HTML plano</a>: una página de 20 líneas, sin Angular, con los widgets funcionando.
        </p>
      </section>

      <h2 class="mt-14 text-2xl font-semibold">Galería en vivo</h2>
      <p class="mt-2 max-w-3xl text-sm text-mh-text-muted">Datos reales de la API (la misma petición se comparte entre variantes). Cada variante se elige con los atributos <code>tema</code> y <code>distribucion</code>.</p>
      @for (w of widgets; track w.tipo; let i = $index) {
        <section class="mt-8" [attr.aria-labelledby]="'galeria-' + w.tipo" [mhRevelar]="i * 60">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h3 [id]="'galeria-' + w.tipo" class="flex items-center gap-3 text-lg font-semibold"><mh-icono [nombre]="w.icono" [tamano]="22" class="text-mh-primary" />{{ w.titulo }}</h3>
            <a class="boton" [routerLink]="['/widgets/configurador', w.tipo]">Configurar este widget <mh-icono nombre="diagonal" [tamano]="16" /></a>
          </div>
          <div class="mt-4 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
            @for (v of variantes; track v.nombre) {
              <figure class="tarjeta flex flex-col gap-3">
                <figcaption class="text-xs font-semibold uppercase tracking-[0.14em] text-mh-text-muted">{{ v.nombre }}</figcaption>
                <mh-vista-widget [tipo]="w.tipo" [tema]="v.atributos.tema" [distribucion]="v.atributos.distribucion" />
              </figure>
            }
          </div>
        </section>
      }

      <h2 class="mt-16 mb-2 text-2xl font-semibold">Cópialo en tu sitio</h2>
      <p class="max-w-3xl text-sm text-mh-text-muted">Elige dónde lo vas a pegar. La clave pública <code>mhhub_pub_…</code> se crea en tu cuenta y solo funciona en los dominios que autorices.</p>
      <div role="group" aria-label="Plataforma" class="mt-4 flex flex-wrap gap-2">
        @for (m of marcos; track m.id) {
          <button type="button" class="rounded-full border px-4 py-1.5 text-sm transition-colors" [class]="marco() === m.id ? 'border-mh-primary bg-mh-primary text-mh-primary-foreground' : 'border-mh-border hover:border-mh-primary'" [attr.aria-pressed]="marco() === m.id" (click)="marco.set(m.id)">{{ m.texto }}</button>
        }
      </div>
      <div class="mt-4">
        <p class="mb-3 max-w-3xl text-sm text-mh-text-muted">{{ actual().ayuda }}</p>
        <mh-bloque-codigo [titulo]="actual().texto" [codigo]="actual().codigo" />
      </div>
      <p class="mt-4 max-w-3xl text-sm text-mh-text-muted">
        Si tu sitio usa una política CSP restrictiva o un CMS que bloquea scripts, tendrás que permitir el script de widgets y la API.
        No se garantiza compatibilidad con todos los CMS.
      </p>
    </div>
  `,
})
export class Widgets {
  protected readonly variantes = variantes;
  protected readonly widgets = [
    { tipo: 'hora', titulo: 'Hora mundial', icono: 'reloj' as const },
    { tipo: 'divisas', titulo: 'Tipos de cambio', icono: 'divisas' as const },
    { tipo: 'efemerides', titulo: 'Efemérides', icono: 'calendario' as const },
  ];

  private static readonly script = '<script src="https://TU-PORTAL/widgets/v1.js" defer></script>';
  private static readonly etiqueta = '<mh-hub-widget tipo="hora" clave-publica="mhhub_pub_TU_CLAVE_PUBLICA"\n  zonas="America/Havana,Europe/Madrid"></mh-hub-widget>';

  protected readonly marcos: { id: Marco; texto: string; ayuda: string; codigo: string }[] = [
    {
      id: 'html',
      texto: 'HTML',
      ayuda: 'Pega el script una vez (en el <head> o antes de </body>) y la etiqueta donde quieras el widget.',
      codigo: `<!-- 1. Una sola vez en la página -->\n${Widgets.script}\n\n<!-- 2. Donde quieras verlo -->\n${Widgets.etiqueta}`,
    },
    {
      id: 'wordpress',
      texto: 'WordPress',
      ayuda: 'Añade un bloque «HTML personalizado» y pega ambas partes. Si tu tema o un plugin de seguridad bloquea scripts, permite el dominio del portal.',
      codigo: `<!-- Bloque «HTML personalizado» -->\n${Widgets.script}\n${Widgets.etiqueta}`,
    },
    {
      id: 'angular',
      texto: 'Angular',
      ayuda: 'Añade el script en index.html y declara CUSTOM_ELEMENTS_SCHEMA en el componente que use la etiqueta.',
      codigo: `<!-- src/index.html -->\n${Widgets.script}\n\n// componente.ts\n@Component({\n  schemas: [CUSTOM_ELEMENTS_SCHEMA],\n  template: \`<mh-hub-widget tipo="hora" clave-publica="mhhub_pub_TU_CLAVE_PUBLICA"></mh-hub-widget>\`,\n})\nexport class MiComponente {}`,
    },
    {
      id: 'react',
      texto: 'React',
      ayuda: 'Carga el script una vez (index.html) y usa la etiqueta como cualquier elemento HTML. En React 19 los atributos se pasan tal cual.',
      codigo: `<!-- public/index.html -->\n${Widgets.script}\n\n// MiWidget.jsx\nexport const MiWidget = () => (\n  <mh-hub-widget tipo="hora" clave-publica="mhhub_pub_TU_CLAVE_PUBLICA" zonas="America/Havana" />\n);`,
    },
  ];
  protected readonly marco = signal<Marco>('html');
  protected actual(): { texto: string; ayuda: string; codigo: string } {
    return this.marcos.find((m) => m.id === this.marco()) ?? { texto: 'HTML', ayuda: '', codigo: '' };
  }

  constructor() {
    void cargarWidgets();
  }
}
