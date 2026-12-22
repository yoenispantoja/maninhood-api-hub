import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BloqueCodigo } from '../../compartido/bloque-codigo';
import { CabeceraPagina } from '../../compartido/cabecera-pagina';
import { fragmentos } from '../../compartido/ejemplos';
import { EstadoServicio } from '../../compartido/estado-servicio';
import { widgetDe } from '../../compartido/galeria';
import { VistaWidget } from '../../compartido/vista-widget';
import { ServicioContrato } from '../../nucleo/contrato';
import { Aviso } from '../../compartido/aviso';
import { Burbuja } from '../../compartido/burbuja';
import { EspacioAnuncio } from '../../compartido/espacio-anuncio';
import { Icono, iconoDeServicio } from '../../compartido/icono';
import { BandaPromo } from '../../compartido/promo';
import { MenuDocumentacion } from './menu';

@Component({
  selector: 'mh-documentacion-servicio',
  imports: [RouterLink, BloqueCodigo, EstadoServicio, CabeceraPagina, VistaWidget, Aviso, Burbuja, EspacioAnuncio, Icono, BandaPromo, MenuDocumentacion],
  template: `
    <mh-cabecera-pagina sobretitulo="Documentación · servicio" [titulo]="operacion()?.summary ?? (contrato.operaciones().length > 0 ? 'Servicio no documentado' : 'Servicio')" [icono]="icono()" />
    <div class="contenedor grid gap-8 py-8 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <mh-menu-documentacion />
      <div class="min-w-0">
      <p class="text-sm"><a routerLink="/documentacion">Documentación</a> / {{ servicio() }}</p>
      @if (operacion(); as o) {
        <div class="mt-4 flex flex-wrap items-center gap-4">
          <code class="rounded-mh-sm bg-mh-surface-muted px-2 py-1 text-mh-link">GET {{ o.ruta }}</code>
          <mh-estado-servicio [estado]="o.estado" />
        </div>
        <p class="mt-4 max-w-3xl leading-relaxed text-mh-text-muted">{{ o.description }}</p>

        @if (widget(); as w) {
          <section aria-labelledby="como-widget" class="mt-10 grid gap-6 rounded-mh-lg border border-mh-border-subtle bg-mh-surface-muted p-5 sm:p-7 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
            <div>
              <h2 id="como-widget" class="text-xl font-semibold"><span aria-hidden="true">✨ </span>Así se ve como widget</h2>
              <p class="mt-2 text-sm text-mh-text-muted">{{ w.resumen }} Es una vista en vivo, con datos reales.</p>
              <mh-burbuja class="mt-4" icono="megafono">Cambia colores, vista y filtros en la galería y copia una sola línea.</mh-burbuja>
              <a class="boton-principal mt-4" routerLink="/widgets" [queryParams]="{ widget: w.tipo }">Personalizarlo en la galería</a>
            </div>
            <mh-vista-widget [tipo]="w.tipo" />
          </section>
        }

        <div class="mt-10 grid gap-10 2xl:grid-cols-[minmax(0,1fr)_28rem] [&>*]:min-w-0">
          <section>
            <h2 class="titulo-doc mb-4 text-xl font-semibold"><mh-icono nombre="buscar" [tamano]="20" />Parámetros</h2>
            <div class="relative overflow-x-auto">
              <table class="tabla">
                <thead><tr><th scope="col">Nombre</th><th scope="col">Requerido</th><th scope="col">Descripción</th><th scope="col">Ejemplo</th></tr></thead>
                <tbody>
                  @for (p of o.parameters; track p.name) {
                    <tr>
                      <td><code>{{ p.name }}</code></td>
                      <td>{{ p.required ? 'Sí' : 'No' }}</td>
                      <td class="text-mh-text-muted">
                        {{ p.description }}
                        @if (p.schema.enum) { <br /><span class="text-xs">Valores: {{ p.schema.enum.join(', ') }}</span> }
                      </td>
                      <td>@if (p.schema.example) { <code>{{ p.schema.example }}</code> }</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <p class="mt-3 text-sm text-mh-text-muted">Cabecera obligatoria: <code>X-API-Key</code>. Parámetros desconocidos o repetidos devuelven 400.</p>
            <mh-aviso tipo="consejo" titulo="Prueba antes de programar">En la <a routerLink="/consola">consola</a> puedes lanzar esta ruta y ver la respuesta real.</mh-aviso>

            <h2 class="titulo-doc mt-10 mb-4 text-xl font-semibold"><mh-icono nombre="llaves" [tamano]="20" />Respuestas</h2>
            <table class="tabla">
              <tbody>
                @for (r of respuestas(); track r[0]) {
                  <tr><td class="w-16"><code>{{ r[0] }}</code></td><td class="text-mh-text-muted">{{ r[1] }}</td></tr>
                }
              </tbody>
            </table>
            <p class="mt-4 text-sm text-mh-text-muted">Esquemas completos en la <a routerLink="/documentacion/referencia">referencia OpenAPI</a>.</p>
          </section>
          <section aria-label="Ejemplos de código" class="space-y-4">
            <h2 class="titulo-doc text-xl font-semibold"><mh-icono nombre="terminal" [tamano]="20" />Ejemplos</h2>
            @for (f of ejemplos(); track f.titulo) {
              <mh-bloque-codigo [titulo]="f.titulo" [codigo]="f.codigo" />
            }
          </section>
        </div>
        <mh-espacio-anuncio class="mt-10" hueco="docs-inferior" />
        <mh-promo class="mt-10" tipo="clave" />
      } @else if (contrato.error()) {
        <p role="alert" class="mt-6">No se pudo cargar el contrato.</p>
      } @else if (contrato.operaciones().length > 0) {
        <mh-burbuja class="mt-6 max-w-xl" icono="espera">«{{ servicio() }}» no existe o aún no está disponible. Elige otro en el menú o <a routerLink="/servicios">mira el catálogo</a>.</mh-burbuja>
        <mh-promo class="mt-10" tipo="widget" />
      } @else {
        <p class="mt-6 text-mh-text-muted" aria-busy="true">Cargando…</p>
      }
      </div>
    </div>
  `,
})
export class DocumentacionServicio {
  readonly servicio = input.required<string>();
  protected readonly contrato = inject(ServicioContrato);
  protected readonly operacion = computed(() => this.contrato.operacion(this.servicio()));
  protected readonly icono = computed(() => iconoDeServicio[this.servicio()] ?? 'modulos');
  /** Solo para servicios publicados que tienen widget; un subrecurso (beisbol-cubano/lideres) muestra el de su servicio. */
  protected readonly widget = computed(() => (this.operacion() ? (widgetDe(this.servicio()) ?? widgetDe(this.servicio().split('/')[0] ?? '')) : undefined));
  protected readonly ejemplos = computed(() => {
    const o = this.operacion();
    return o ? fragmentos(o) : [];
  });
  protected readonly respuestas = computed(() => Object.entries(this.operacion()?.responses ?? {}).map(([c, r]) => [c, r.description]));

  constructor() {
    this.contrato.cargar();
  }
}
