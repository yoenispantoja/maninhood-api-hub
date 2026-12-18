import { CUSTOM_ELEMENTS_SCHEMA, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BloqueCodigo } from '../compartido/bloque-codigo';
import { cargarWidgets } from '../compartido/cargar-widgets';

@Component({
  selector: 'mh-widgets',
  imports: [RouterLink, BloqueCodigo],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <div class="contenedor py-12">
      <h1 class="text-3xl font-bold">Widgets</h1>
      <p class="mt-3 max-w-2xl text-mh-text-muted">
        Componentes web nativos que funcionan en cualquier página, sin frameworks. Usan una clave pública limitada a tus dominios,
        consultan solo cuando están visibles y siempre muestran la fuente. Las vistas previas usan datos de ejemplo.
      </p>
      <div class="mt-10 grid gap-8 md:grid-cols-3">
        @for (w of widgets; track w.tipo) {
          <section class="flex flex-col gap-4">
            <h2 class="text-lg font-semibold">{{ w.titulo }}</h2>
            <mh-hub-widget [attr.tipo]="w.tipo" demostracion></mh-hub-widget>
            <a class="boton self-start" [routerLink]="['/widgets/configurador', w.tipo]">Configurar</a>
          </section>
        }
      </div>
      <h2 class="mt-14 mb-4 text-xl font-semibold">Instalación</h2>
      <mh-bloque-codigo titulo="HTML" [codigo]="instalacion" />
      <p class="mt-4 max-w-3xl text-sm text-mh-text-muted">
        Si tu sitio usa una política CSP restrictiva o un CMS que bloquea scripts, tendrás que permitir el script de widgets y la API.
        No se garantiza compatibilidad con todos los CMS.
      </p>
    </div>
  `,
})
export class Widgets {
  protected readonly widgets = [
    { tipo: 'hora', titulo: 'Hora mundial' },
    { tipo: 'divisas', titulo: 'Tipos de cambio' },
    { tipo: 'efemerides', titulo: 'Efemérides' },
  ];
  protected readonly instalacion = `<!-- Script de widgets (aún sin host público: en local se sirve desde el portal) -->
<script src="/widgets/v1.js" defer></script>

<mh-hub-widget tipo="hora" clave-publica="mhhub_pub_TU_CLAVE_PUBLICA"
  zonas="America/Havana,Europe/Madrid"></mh-hub-widget>`;

  constructor() {
    void cargarWidgets();
  }
}
