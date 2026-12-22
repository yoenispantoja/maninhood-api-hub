import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { ServicioCatalogo } from '../../catalogo';
import { Icono, iconoDeServicio, type NombreIcono } from '../../compartido/icono';
import { ServicioContrato } from '../../nucleo/contrato';

interface Apartado {
  texto: string;
  icono: NombreIcono;
  fragmento: string;
}

const GUIA: { titulo: string; apartados: Apartado[] }[] = [
  {
    titulo: 'Para empezar',
    apartados: [
      { texto: 'Introducción', icono: 'libro', fragmento: 'introduccion' },
      { texto: 'Autenticación', icono: 'llave', fragmento: 'autenticacion' },
      { texto: 'Inicio rápido', icono: 'cohete', fragmento: 'inicio-rapido' },
    ],
  },
  {
    titulo: 'Cómo responde',
    apartados: [
      { texto: 'Respuestas y caché', icono: 'llaves', fragmento: 'respuestas' },
      { texto: 'Cuotas', icono: 'medidor', fragmento: 'cuotas' },
      { texto: 'Errores', icono: 'advertencia', fragmento: 'errores' },
    ],
  },
];

/** Menú lateral de la documentación: fijo en escritorio y plegable en móvil. */
@Component({
  selector: 'mh-menu-documentacion',
  imports: [RouterLink, RouterLinkActive, Icono],
  host: { class: 'block min-w-0 lg:sticky lg:top-20 lg:self-start', '(window:scroll)': 'alScroll()' },
  template: `
    <button type="button" class="boton w-full !justify-between lg:hidden" [attr.aria-expanded]="abierto()" aria-controls="indice-documentacion" (click)="abierto.set(!abierto())">
      <span class="inline-flex items-center gap-2"><mh-icono nombre="libro" [tamano]="16" />Menú de la documentación</span>
      <mh-icono [nombre]="abierto() ? 'cerrar' : 'menu'" [tamano]="16" />
    </button>
    <nav id="indice-documentacion" aria-label="Documentación" class="mt-3 rounded-mh-lg border border-mh-border-subtle bg-mh-surface p-3 text-sm lg:mt-0 lg:block lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto" [class.hidden]="!abierto()">
      @for (g of guia; track g.titulo) {
        <p class="px-2.5 pb-1 pt-3 text-xs font-semibold uppercase tracking-wider text-mh-text-muted first:pt-1">{{ g.titulo }}</p>
        <ul>
          @for (a of g.apartados; track a.fragmento) {
            <li>
              <a routerLink="/documentacion" [fragment]="a.fragmento" [class]="clases + (seccion() === a.fragmento ? ' bg-mh-surface-raised !text-mh-link font-semibold' : '')" [attr.aria-current]="seccion() === a.fragmento ? 'location' : null" (click)="abierto.set(false)">
                <mh-icono [nombre]="a.icono" [tamano]="16" />{{ a.texto }}
              </a>
            </li>
          }
        </ul>
      }
      @for (g of servicios(); track g.categoria) {
        <p class="px-2.5 pb-1 pt-4 text-xs font-semibold uppercase tracking-wider text-mh-text-muted">{{ g.categoria }}</p>
        <ul>
          @for (s of g.operaciones; track s.slug) {
            <li>
              <a [routerLink]="['/documentacion', s.slug]" routerLinkActive="bg-mh-surface-raised !text-mh-link font-semibold" ariaCurrentWhenActive="page" [class]="clases" (click)="abierto.set(false)">
                <mh-icono [nombre]="s.icono" [tamano]="16" />{{ s.titulo }}
              </a>
            </li>
          }
        </ul>
      }
      <p class="px-2.5 pb-1 pt-4 text-xs font-semibold uppercase tracking-wider text-mh-text-muted">Referencia</p>
      <ul>
        <li><a routerLink="/documentacion/referencia" [class]="clases" (click)="abierto.set(false)"><mh-icono nombre="codigo" [tamano]="16" />Referencia OpenAPI</a></li>
        <li><a href="/openapi.json" download [class]="clases"><mh-icono nombre="base" [tamano]="16" />Descargar openapi.json</a></li>
      </ul>
    </nav>
  `,
})
export class MenuDocumentacion {
  private readonly contrato = inject(ServicioContrato);
  private readonly catalogo = inject(ServicioCatalogo);
  protected readonly guia = GUIA;
  protected readonly clases = 'flex items-center gap-2.5 rounded-mh-md px-2.5 py-1 text-mh-text no-underline transition-colors hover:bg-mh-surface-muted hover:no-underline [&>mh-icono]:text-mh-primary';
  protected readonly abierto = signal(false);
  protected readonly seccion = signal('');

  /** Servicios del contrato, agrupados por la categoría de su ficha. */
  protected readonly servicios = computed(() => {
    const entradas = this.catalogo.entradas();
    const grupos = new Map<string, { slug: string; titulo: string; icono: NombreIcono }[]>();
    for (const o of this.contrato.operaciones()) {
      const base = o.slug.split('/')[0] ?? o.slug;
      const categoria = entradas.find((e) => e.slug === base)?.categoria ?? 'Otros servicios';
      const lista = grupos.get(categoria) ?? [];
      lista.push({ slug: o.slug, titulo: o.summary, icono: iconoDeServicio[base] ?? 'modulos' });
      grupos.set(categoria, lista);
    }
    return [...grupos].map(([categoria, operaciones]) => ({ categoria, operaciones }));
  });

  constructor() {
    this.contrato.cargar();
    this.catalogo.cargar();
  }

  /** Marca el apartado que se está leyendo (solo existen en el índice). */
  protected alScroll(): void {
    let actual = '';
    for (const { fragmento } of GUIA.flatMap((g) => g.apartados)) {
      const titulo = document.getElementById(fragmento);
      if (titulo && titulo.getBoundingClientRect().top < 160) actual = fragmento;
    }
    this.seccion.set(actual);
  }
}
