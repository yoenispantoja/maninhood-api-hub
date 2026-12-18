import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ServicioTema } from './nucleo/tema';

@Component({
  selector: 'mh-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <a href="#contenido" class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 boton">Saltar al contenido</a>
    <header class="border-b border-mh-border bg-mh-surface">
      <div class="contenedor flex flex-wrap items-center gap-x-8 gap-y-3 py-4">
        <!-- Logo oficial según el tema; en móvil estrecho, el icono con texto accesible. -->
        <a routerLink="/" class="flex items-center text-mh-text no-underline hover:no-underline" aria-label="ManinHood API Hub, inicio">
          <img [src]="tema.tema() === 'claro' ? '/assets/brand/logo-apihub-claro.svg' : '/assets/brand/logo-apihub-oscuro.svg'" alt="" width="463" height="61" class="hidden h-9 w-auto sm:block" />
          <img src="/assets/brand/icono-apihub.svg" alt="" width="40" height="40" class="size-10 sm:hidden" />
          <span class="sr-only sm:hidden">ManinHood API Hub</span>
        </a>
        <nav aria-label="Principal" class="order-3 w-full overflow-x-auto md:order-none md:w-auto">
          <ul class="flex gap-5 text-sm">
            @for (enlace of enlaces; track enlace.ruta) {
              <li>
                <a [routerLink]="enlace.ruta" routerLinkActive="!text-mh-text font-semibold" class="whitespace-nowrap text-mh-text-muted no-underline hover:text-mh-text">{{ enlace.texto }}</a>
              </li>
            }
          </ul>
        </nav>
        <div class="ml-auto flex items-center gap-3">
          <button type="button" class="boton !px-3" (click)="tema.alternar()" [attr.aria-label]="tema.tema() === 'claro' ? 'Activar tema oscuro' : 'Activar tema claro'">
            {{ tema.tema() === 'claro' ? 'Oscuro' : 'Claro' }}
          </button>
          <a routerLink="/acceso" class="boton-principal hidden sm:inline-flex">Obtener clave API</a>
        </div>
      </div>
    </header>
    <main id="contenido" tabindex="-1">
      <router-outlet />
    </main>
    <footer class="mt-24 border-t border-mh-border">
      <div class="contenedor flex flex-wrap justify-between gap-4 py-8 text-sm text-mh-text-muted">
        <p>ManinHood API Hub · beta privada, sin despliegue público todavía.</p>
        <ul class="flex gap-5">
          <li><a routerLink="/estado">Estado</a></li>
          <li><a routerLink="/cambios">Cambios</a></li>
          <li><a routerLink="/terminos">Términos</a></li>
          <li><a routerLink="/privacidad">Privacidad</a></li>
        </ul>
      </div>
    </footer>
  `,
})
export class App {
  protected readonly tema = inject(ServicioTema);
  protected readonly enlaces = [
    { ruta: '/servicios', texto: 'Servicios' },
    { ruta: '/documentacion', texto: 'Documentación' },
    { ruta: '/widgets', texto: 'Widgets' },
    { ruta: '/consola', texto: 'Consola' },
  ];
}
