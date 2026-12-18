import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BloqueCodigo } from '../compartido/bloque-codigo';
import { EstadoServicio } from '../compartido/estado-servicio';
import { catalogo } from '../catalogo';

@Component({
  selector: 'mh-inicio',
  imports: [RouterLink, BloqueCodigo, EstadoServicio],
  template: `
    <section class="border-b border-mh-border bg-mh-surface">
      <div class="contenedor grid gap-12 py-16 md:grid-cols-[1.1fr_1fr] md:py-24">
        <div class="min-w-0">
          <p class="mb-4 text-sm font-medium text-mh-link">APIs REST y widgets, en español</p>
          <h1 class="text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl">Tú desarrollas. Nosotros proporcionamos los datos.</h1>
          <p class="mt-6 max-w-xl text-lg leading-relaxed text-mh-text-muted">
            Información cotidiana servida desde datos propios y precargados, con fuente y frescura en cada respuesta.
            Una clave, cuotas claras y la misma estructura en todos los servicios.
          </p>
          <div class="mt-8 flex flex-wrap gap-3">
            <a routerLink="/servicios" class="boton-principal">Explorar servicios</a>
            <a routerLink="/documentacion" class="boton">Leer la documentación</a>
          </div>
        </div>
        <div class="min-w-0">
          <mh-bloque-codigo titulo="GET /v1/hora?zonas=America/Havana (ejemplo ilustrativo)" [codigo]="ejemplo" />
          <p class="mt-2 text-xs text-mh-text-muted">Respuesta recortada. La forma es la del contrato; los valores son ilustrativos.</p>
        </div>
      </div>
    </section>

    <section class="contenedor py-16">
      <div class="mb-8 flex items-end justify-between gap-4">
        <h2 class="text-2xl font-semibold">Qué hay hoy y qué viene</h2>
        <a routerLink="/servicios" class="text-sm">Ver catálogo completo</a>
      </div>
      <ul class="divide-y divide-mh-border border-y border-mh-border">
        @for (s of servicios; track s.slug) {
          <li class="grid gap-2 py-4 sm:grid-cols-[12rem_1fr_auto] sm:items-center">
            <span class="font-medium">{{ s.nombre }}</span>
            <span class="text-sm text-mh-text-muted">{{ s.descripcion }}</span>
            <mh-estado-servicio [estado]="s.estado" />
          </li>
        }
      </ul>
    </section>

    <section class="contenedor grid gap-10 pb-8 md:grid-cols-3">
      <div>
        <h3 class="font-semibold">Sin llamadas a terceros</h3>
        <p class="mt-2 text-sm leading-relaxed text-mh-text-muted">Tus peticiones nunca disparan consultas a proveedores: se sirven instantáneas validadas o cálculos locales.</p>
      </div>
      <div>
        <h3 class="font-semibold">Fuente y vigencia visibles</h3>
        <p class="mt-2 text-sm leading-relaxed text-mh-text-muted">Cada respuesta indica de dónde salen los datos, cuándo se actualizaron y si están desactualizados.</p>
      </div>
      <div>
        <h3 class="font-semibold">Widgets listos para incrustar</h3>
        <p class="mt-2 text-sm leading-relaxed text-mh-text-muted">Componentes web nativos con clave pública restringida a tus dominios. <a routerLink="/widgets">Ver widgets</a>.</p>
      </div>
    </section>
  `,
})
export class Inicio {
  protected readonly servicios = catalogo;
  protected readonly ejemplo = `{
  "exito": true,
  "datos": [{
    "zona": "America/Havana",
    "fecha": "2026-12-18",
    "hora": "09:30:05",
    "diaSemana": "viernes"
  }],
  "metadatos": {
    "servicio": "hora",
    "fuentes": [{ "nombre": "ManinHood (cálculo local)" }],
    "desactualizado": false
  }
}`;
}
