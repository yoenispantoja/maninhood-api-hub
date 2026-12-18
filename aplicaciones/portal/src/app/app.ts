import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ServicioTema } from './nucleo/tema';

@Component({
  selector: 'mh-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <a href="#contenido" class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 boton">Saltar al contenido</a>
    <header class="border-b border-borde bg-superficie">
      <div class="contenedor flex flex-wrap items-center gap-x-8 gap-y-3 py-4">
        <!-- Wordmark provisional: se sustituirá por el logo oficial de ManinHood con «API Hub» subordinado. -->
        <a routerLink="/" class="flex items-baseline gap-2 text-texto no-underline hover:no-underline" aria-label="ManinHood API Hub, inicio">
          <span class="text-lg font-bold tracking-tight">ManinHood</span>
          <span class="rounded bg-acento-suave px-1.5 py-0.5 text-xs font-semibold uppercase tracking-wider text-acento">API Hub</span>
        </a>
        <nav aria-label="Principal" class="order-3 w-full overflow-x-auto md:order-none md:w-auto">
          <ul class="flex gap-5 text-sm">
            @for (enlace of enlaces; track enlace.ruta) {
              <li>
                <a [routerLink]="enlace.ruta" routerLinkActive="!text-texto font-semibold" class="whitespace-nowrap text-secundario no-underline hover:text-texto">{{ enlace.texto }}</a>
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
    <footer class="mt-24 border-t border-borde">
      <div class="contenedor flex flex-wrap justify-between gap-4 py-8 text-sm text-secundario">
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
