import { Component, ElementRef, Injector, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Icono, type NombreIcono } from './compartido/icono';
import { Pie } from './compartido/pie';
import { ServicioTema } from './nucleo/tema';

/**
 * Estructura común. La cabecera es fija y siempre de superficie profunda (como la web de
 * ManinHood): transparente sobre la banda oscura de cada página y sólida al hacer scroll.
 */
@Component({
  selector: 'mh-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icono, Pie],
  host: { '(window:scroll)': 'alScroll()', '(keydown.escape)': 'cerrarConEscape()' },
  template: `
    <a href="#contenido" class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 boton">Saltar al contenido</a>
    <header
      class="superficie-profunda fixed inset-x-0 top-0 z-40 border-b text-white transition-colors duration-300"
      [class]="desplazado() || menuAbierto() ? 'border-white/10 bg-mh-deep shadow-lg shadow-black/20' : 'border-transparent bg-transparent'"
    >
      <div class="contenedor flex h-16 items-center gap-x-4 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-x-8">
        <!-- Logo oficial para fondo oscuro (la cabecera siempre lo es); en móvil estrecho, el icono con texto accesible. -->
        <a routerLink="/" class="flex shrink-0 items-center justify-self-start no-underline hover:no-underline" aria-label="ManinHood API Hub, inicio" (click)="cerrarMenu()">
          <img src="/assets/brand/logo-apihub-oscuro.svg" alt="" width="463" height="61" class="hidden h-8 w-auto sm:block" />
          <img src="/assets/brand/icono-apihub.svg" alt="" width="40" height="40" class="size-9 sm:hidden" />
          <span class="sr-only sm:hidden">ManinHood API Hub</span>
        </a>
        <!-- Rejilla de tres columnas: logo a la izquierda, menú centrado y acciones a la derecha. -->
        <nav aria-label="Principal" class="hidden justify-self-center lg:block">
          <ul class="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] p-1 text-sm">
            @for (enlace of enlaces; track enlace.ruta) {
              <li>
                <a
                  [routerLink]="enlace.ruta"
                  routerLinkActive="!bg-mh-mint/15 !text-mh-mint"
                  class="flex items-center gap-2 rounded-full px-3.5 py-1.5 font-medium text-white/80 no-underline transition-colors hover:bg-white/[0.07] hover:text-white hover:no-underline lg:px-4"
                  ><mh-icono [nombre]="enlace.icono" [tamano]="16" class="opacity-80" />{{ enlace.texto }}</a
                >
              </li>
            }
          </ul>
        </nav>
        <div class="ml-auto flex items-center gap-2 lg:ml-0 lg:justify-self-end">
          <button
            type="button"
            class="inline-flex items-center gap-2 rounded-full border border-white/30 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:border-mh-mint hover:text-mh-mint"
            (click)="tema.alternar()"
            [attr.aria-label]="tema.tema() === 'claro' ? 'Activar tema oscuro' : 'Activar tema claro'"
          >
            <mh-icono [nombre]="tema.tema() === 'claro' ? 'luna' : 'sol'" [tamano]="16" />
            <span class="hidden sm:inline lg:hidden xl:inline">{{ tema.tema() === 'claro' ? 'Oscuro' : 'Claro' }}</span>
          </button>
          <span class="hidden lg:inline-flex"><a routerLink="/acceso" class="boton-menta whitespace-nowrap !px-3.5 !py-2 xl:!px-5" aria-label="Obtener clave API"><mh-icono nombre="llave" [tamano]="16" class="xl:hidden" /><span class="hidden xl:inline">Obtener clave API</span> <mh-icono nombre="diagonal" [tamano]="16" class="hidden xl:inline-flex" /></a></span>
          <button
            #botonMenu
            type="button"
            class="inline-flex size-10 items-center justify-center rounded-full border border-white/30 text-white transition-colors hover:border-mh-mint hover:text-mh-mint lg:hidden"
            [attr.aria-expanded]="menuAbierto()"
            aria-controls="menu-movil"
            [attr.aria-label]="menuAbierto() ? 'Cerrar menú' : 'Abrir menú'"
            (click)="alternarMenu()"
          >
            <mh-icono [nombre]="menuAbierto() ? 'cerrar' : 'menu'" [tamano]="20" />
          </button>
        </div>
      </div>
      @if (menuAbierto()) {
        <nav id="menu-movil" #panelMenu aria-label="Menú móvil" class="border-t border-white/10 lg:hidden" (keydown.tab)="atraparTab($event)">
          <ul class="contenedor space-y-1 py-4">
            @for (enlace of enlaces; track enlace.ruta) {
              <li>
                <a [routerLink]="enlace.ruta" routerLinkActive="!text-mh-mint" class="flex items-center gap-3 rounded-mh-md px-3 py-3 text-base font-medium text-white no-underline hover:bg-white/5 hover:no-underline" (click)="cerrarMenu()"><mh-icono [nombre]="enlace.icono" [tamano]="18" class="opacity-80" />{{ enlace.texto }}</a>
              </li>
            }
            <li class="pt-3"><a routerLink="/acceso" class="boton-menta w-full" (click)="cerrarMenu()">Obtener clave API <mh-icono nombre="diagonal" [tamano]="16" /></a></li>
          </ul>
        </nav>
      }
    </header>
    <main id="contenido" tabindex="-1" class="outline-none">
      <router-outlet />
    </main>
    <mh-pie />
  `,
})
export class App {
  protected readonly tema = inject(ServicioTema);
  private readonly inyector = inject(Injector);
  protected readonly desplazado = signal(false);
  protected readonly menuAbierto = signal(false);
  private readonly botonMenu = viewChild<ElementRef<HTMLButtonElement>>('botonMenu');
  private readonly panelMenu = viewChild<ElementRef<HTMLElement>>('panelMenu');
  // Documentación cierra el menú: primero se ve qué hay y cómo luce; luego, cómo integrarlo.
  protected readonly enlaces: { ruta: string; texto: string; icono: NombreIcono }[] = [
    { ruta: '/servicios', texto: 'Servicios', icono: 'base' },
    { ruta: '/widgets', texto: 'Widgets', icono: 'modulos' },
    { ruta: '/consola', texto: 'Consola', icono: 'terminal' },
    { ruta: '/documentacion', texto: 'Documentación', icono: 'libro' },
  ];

  protected alScroll(): void {
    this.desplazado.set(scrollY > 24);
  }

  protected alternarMenu(): void {
    if (this.menuAbierto()) {
      this.cerrarMenu();
      return;
    }
    this.menuAbierto.set(true);
    // El foco pasa al primer enlace del panel cuando ya existe en el DOM.
    afterNextRender(() => this.panelMenu()?.nativeElement.querySelector<HTMLElement>('a')?.focus(), { injector: this.inyector });
  }

  protected cerrarMenu(): void {
    this.menuAbierto.set(false);
  }

  protected cerrarConEscape(): void {
    if (!this.menuAbierto()) return;
    this.cerrarMenu();
    this.botonMenu()?.nativeElement.focus();
  }

  /** Mantiene el foco dentro del botón y del panel mientras el menú móvil está abierto. */
  protected atraparTab(evento: Event): void {
    const e = evento as KeyboardEvent;
    const panel = this.panelMenu()?.nativeElement;
    const boton = this.botonMenu()?.nativeElement;
    if (!panel || !boton) return;
    const enlaces = [...panel.querySelectorAll<HTMLElement>('a')];
    const primero = enlaces[0];
    const ultimo = enlaces[enlaces.length - 1];
    if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      boton.focus();
    } else if (e.shiftKey && document.activeElement === primero) {
      e.preventDefault();
      boton.focus();
    }
  }
}
