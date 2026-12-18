import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FondoRed } from './fondo-red';
import { Icono } from './icono';

interface Columna {
  titulo: string;
  enlaces: { texto: string; ruta: string; fragmento?: string; externo?: string }[];
}

/** Pie común a todas las páginas: marca, columnas de enlaces y firma de ManinHood. */
@Component({
  selector: 'mh-pie',
  imports: [RouterLink, FondoRed, Icono],
  host: { class: 'superficie-profunda relative isolate mt-24 block overflow-hidden bg-mh-deep text-mh-deep-muted' },
  template: `
    <mh-fondo-red [suave]="true" />
    <div class="contenedor relative grid gap-12 pb-10 pt-16 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
      <div>
        <img src="/assets/brand/logo-apihub-oscuro.svg" alt="ManinHood API Hub" width="463" height="61" class="h-9 w-auto" loading="lazy" />
        <p class="mt-5 max-w-xs text-sm leading-relaxed">
          APIs REST y widgets con información cotidiana, en español. Datos propios y precargados, con fuente y frescura visibles en cada respuesta.
        </p>
        <a href="https://manin-hood.com" rel="noopener" class="mt-6 inline-flex items-center gap-2 text-sm font-medium text-mh-mint no-underline hover:text-white hover:no-underline">
          Un producto de ManinHood <mh-icono nombre="diagonal" [tamano]="16" />
        </a>
      </div>
      @for (c of columnas; track c.titulo) {
        <nav [attr.aria-label]="c.titulo">
          <h2 class="!font-sans text-xs font-semibold uppercase tracking-[0.18em] !text-white">{{ c.titulo }}</h2>
          <ul class="mt-5 space-y-3 text-sm">
            @for (e of c.enlaces; track e.texto) {
              <li>
                @if (e.externo) {
                  <a [href]="e.externo" download class="text-mh-deep-muted no-underline hover:text-mh-mint hover:no-underline">{{ e.texto }}</a>
                } @else {
                  <a [routerLink]="e.ruta" [fragment]="e.fragmento" class="text-mh-deep-muted no-underline hover:text-mh-mint hover:no-underline">{{ e.texto }}</a>
                }
              </li>
            }
          </ul>
        </nav>
      }
    </div>
    <div class="relative border-t border-white/10">
      <div class="contenedor flex flex-wrap items-center justify-between gap-3 py-6 text-xs">
        <p>© 2026 ManinHood · API Hub, beta privada sin despliegue público todavía.</p>
        <p class="font-mono">0 llamadas a terceros por petición</p>
      </div>
      <p class="contenedor pb-6 text-xs text-mh-deep-muted/80">
        Fotografías de
        <a href="https://unsplash.com/@jakubzerdzicki" rel="noopener" class="text-mh-deep-muted underline">Jakub Żerdzicki</a>,
        <a href="https://unsplash.com/@traveleroohlala" rel="noopener" class="text-mh-deep-muted underline">Meg von Haartman</a> y
        <a href="https://unsplash.com/@tvick" rel="noopener" class="text-mh-deep-muted underline">Taylor Vick</a> en Unsplash ·
        Iconos <a href="https://lucide.dev" rel="noopener" class="text-mh-deep-muted underline">Lucide</a> (ISC) · Tipografías Sora, Instrument Sans y Fira Code (SIL OFL).
      </p>
    </div>
  `,
})
export class Pie {
  protected readonly columnas: Columna[] = [
    {
      titulo: 'Producto',
      enlaces: [
        { texto: 'Servicios', ruta: '/servicios' },
        { texto: 'Widgets', ruta: '/widgets' },
        { texto: 'Consola', ruta: '/consola' },
        { texto: 'Estado', ruta: '/estado' },
        { texto: 'Cambios', ruta: '/cambios' },
      ],
    },
    {
      titulo: 'Desarrolladores',
      enlaces: [
        { texto: 'Documentación', ruta: '/documentacion' },
        { texto: 'Inicio rápido', ruta: '/documentacion', fragmento: 'inicio-rapido' },
        { texto: 'Referencia OpenAPI', ruta: '/documentacion/referencia' },
        { texto: 'Descargar openapi.json', ruta: '', externo: '/openapi.json' },
        { texto: 'Obtener clave API', ruta: '/acceso' },
      ],
    },
    {
      titulo: 'Legal',
      enlaces: [
        { texto: 'Términos', ruta: '/terminos' },
        { texto: 'Privacidad', ruta: '/privacidad' },
      ],
    },
  ];
}
