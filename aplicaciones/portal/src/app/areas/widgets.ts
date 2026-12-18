import { CUSTOM_ELEMENTS_SCHEMA, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BloqueCodigo } from '../compartido/bloque-codigo';
import { CabeceraPagina } from '../compartido/cabecera-pagina';
import { Icono } from '../compartido/icono';
import { Revelar } from '../compartido/movimiento';
import { cargarWidgets } from '../compartido/cargar-widgets';

@Component({
  selector: 'mh-widgets',
  imports: [RouterLink, BloqueCodigo, CabeceraPagina, Icono, Revelar],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <mh-cabecera-pagina sobretitulo="Componentes web" titulo="Widgets">
      Componentes web nativos que funcionan en cualquier página, sin frameworks. Usan una clave pública limitada a tus dominios,
      consultan solo cuando están visibles y siempre muestran la fuente. Las vistas previas usan datos de ejemplo.
    </mh-cabecera-pagina>
    <div class="contenedor py-12">
      <div class="grid gap-6 md:grid-cols-3">
        @for (w of widgets; track w.tipo; let i = $index) {
          <section class="tarjeta flex flex-col gap-4" [mhRevelar]="i * 90">
            <h2 class="flex items-center gap-3 text-lg font-semibold"><mh-icono [nombre]="w.icono" [tamano]="22" class="text-mh-primary" />{{ w.titulo }}</h2>
            <mh-hub-widget [attr.tipo]="w.tipo" demostracion></mh-hub-widget>
            <a class="boton self-start" [routerLink]="['/widgets/configurador', w.tipo]">Configurar <mh-icono nombre="diagonal" [tamano]="16" /></a>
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
    { tipo: 'hora', titulo: 'Hora mundial', icono: 'reloj' as const },
    { tipo: 'divisas', titulo: 'Tipos de cambio', icono: 'divisas' as const },
    { tipo: 'efemerides', titulo: 'Efemérides', icono: 'calendario' as const },
  ];
  protected readonly instalacion = `<!-- Script de widgets (aún sin host público: en local se sirve desde el portal) -->
<script src="/widgets/v1.js" defer></script>

<mh-hub-widget tipo="hora" clave-publica="mhhub_pub_TU_CLAVE_PUBLICA"
  zonas="America/Havana,Europe/Madrid"></mh-hub-widget>`;

  constructor() {
    void cargarWidgets();
  }
}
