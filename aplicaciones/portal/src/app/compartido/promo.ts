import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icono, type NombreIcono } from './icono';

interface Promo {
  emoji: string;
  titulo: string;
  texto: string;
  icono: NombreIcono;
  principal: { ruta: string; texto: string };
  secundaria: { ruta: string; texto: string };
}

const PROMOS: Record<'clave' | 'widget', Promo> = {
  clave: {
    emoji: '🔑',
    titulo: 'Obtén tu clave gratis',
    texto: 'La beta es privada, por invitación y sin coste. Pide acceso y empieza a consultar datos en español.',
    icono: 'llave',
    principal: { ruta: '/acceso', texto: 'Pedir mi clave' },
    secundaria: { ruta: '/consola', texto: 'Probar en la consola' },
  },
  widget: {
    emoji: '🧩',
    titulo: 'Pega un widget en 1 minuto',
    texto: 'Elige, ajusta colores y vista, copia una línea y pégala en tu web. Sin frameworks ni compilar nada.',
    icono: 'modulos',
    principal: { ruta: '/widgets', texto: 'Ver la galería' },
    secundaria: { ruta: '/documentacion', texto: 'Cómo se integra' },
  },
};

/** Banda promocional con llamada a la acción. */
@Component({
  selector: 'mh-promo',
  imports: [RouterLink, Icono],
  host: { class: 'block' },
  template: `
    @let p = promo();
    <aside class="superficie-profunda relative isolate overflow-hidden rounded-mh-lg bg-mh-deep p-6 text-white sm:p-9" [attr.aria-label]="p.titulo">
      <div aria-hidden="true" class="pointer-events-none absolute -right-8 -top-10 -z-10 text-mh-mint/10"><mh-icono [nombre]="p.icono" [tamano]="230" [grosor]="1" /></div>
      <div class="flex flex-wrap items-center justify-between gap-6">
        <div class="min-w-0 max-w-2xl">
          <h2 class="text-2xl font-bold !text-white sm:text-3xl"><span aria-hidden="true">{{ p.emoji }} </span>{{ p.titulo }}</h2>
          <p class="mt-2 leading-relaxed text-mh-deep-muted">{{ p.texto }}</p>
        </div>
        <div class="flex flex-wrap gap-3">
          <a [routerLink]="p.principal.ruta" class="boton-menta">{{ p.principal.texto }} <mh-icono nombre="diagonal" [tamano]="16" /></a>
          <a [routerLink]="p.secundaria.ruta" class="boton-contorno">{{ p.secundaria.texto }}</a>
        </div>
      </div>
    </aside>
  `,
})
export class BandaPromo {
  readonly tipo = input<keyof typeof PROMOS>('clave');
  protected readonly promo = computed(() => PROMOS[this.tipo()]);
}
