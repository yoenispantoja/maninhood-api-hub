import './iconos';
import { Component, ElementRef, OnDestroy, computed, inject, signal, viewChildren } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { CabeceraPagina } from '../../compartido/cabecera-pagina';
import { Icono, type NombreIcono } from '../../compartido/icono';
import { ENTORNO, URL_API } from '../../nucleo/configuracion';
import { ClienteAdmin, mensajeDeError } from './cliente-admin';
import { PestanaEdicion } from './pestana-edicion';
import { PestanaFuentes } from './pestana-fuentes';
import { PestanaRegistro } from './pestana-registro';
import { PestanaReglas } from './pestana-reglas';
import { PestanaServicios } from './pestana-servicios';
import { DialogoConfirmacion, InteraccionAdmin } from './ui';

type Pestana = 'servicios' | 'fuentes' | 'reglas' | 'edicion' | 'registro';

const pestanas: { id: Pestana; texto: string; icono: NombreIcono; avanzada: boolean }[] = [
  { id: 'fuentes', texto: 'Noticias', icono: 'periodico', avanzada: false },
  { id: 'servicios', texto: 'Servicios', icono: 'modulos', avanzada: false },
  { id: 'reglas', texto: 'Reglas', icono: 'ajustes', avanzada: true },
  { id: 'edicion', texto: 'Edición', icono: 'enviar', avanzada: true },
  { id: 'registro', texto: 'Registro', icono: 'registro', avanzada: true },
];

/**
 * Panel de administración del motor (/admin). Carga diferida, fuera del menú y
 * con noindex. Mientras no exista el login con rol, se entra con SECRETO_ADMIN,
 * que solo vive en sessionStorage de la pestaña. El portal no contiene secretos:
 * sin token, esta página no puede leer ni cambiar nada.
 */
@Component({
  selector: 'mh-admin',
  imports: [CabeceraPagina, Icono, DialogoConfirmacion, PestanaServicios, PestanaFuentes, PestanaReglas, PestanaEdicion, PestanaRegistro],
  providers: [InteraccionAdmin],
  template: `
    <mh-cabecera-pagina sobretitulo="Motor de servicios" titulo="Administración">
      Aprueba medios, recoge sus titulares y publícalos. Entorno <strong>{{ entorno }}</strong> · API <code>{{ urlApi }}</code>.
    </mh-cabecera-pagina>

    <div class="contenedor py-10">
      @if (!cliente.token()) {
        <form class="mx-auto max-w-lg rounded-mh-lg border border-mh-border-subtle bg-mh-surface p-6 shadow-xl shadow-mh-deep/5" (submit)="$event.preventDefault(); entrar(token.value)" aria-labelledby="titulo-acceso">
          <span class="inline-flex size-12 items-center justify-center rounded-full bg-mh-primary/10 text-mh-primary"><mh-icono nombre="llave" [tamano]="24" /></span>
          <h2 id="titulo-acceso" class="mt-4 text-xl">Acceso de operador</h2>
          <p class="mt-2 text-sm leading-relaxed text-mh-text-muted">Pega el <code>SECRETO_ADMIN</code> del Worker. Se guarda solo en esta pestaña (sessionStorage) y se borra al cerrarla.</p>
          <label for="token" class="etiqueta mt-5">Token de administración</label>
          <input #token id="token" class="campo font-mono" type="password" autocomplete="off" spellcheck="false" required minlength="40" />
          @if (errorAcceso()) {
            <p class="mt-3 text-sm text-mh-error" role="alert">{{ errorAcceso() }}</p>
          }
          <button type="submit" class="boton-principal mt-5 w-full" [disabled]="entrando()">{{ entrando() ? 'Comprobando…' : 'Entrar' }}</button>
        </form>
      } @else {
        <div class="flex flex-wrap items-center gap-4 border-b border-mh-border-subtle">
          <div role="tablist" aria-label="Secciones de la administración" class="-mb-px flex flex-wrap gap-1" (keydown)="teclado($event)">
            @for (p of visibles(); track p.id) {
              <button
                #botonPestana
                type="button"
                role="tab"
                [id]="'pestana-' + p.id"
                [attr.aria-selected]="activa() === p.id"
                [attr.aria-controls]="'panel-' + p.id"
                [tabindex]="activa() === p.id ? 0 : -1"
                class="inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors"
                [class]="activa() === p.id ? 'border-mh-primary text-mh-primary' : 'border-transparent text-mh-text-muted hover:text-mh-text'"
                (click)="activa.set(p.id)"
              >
                <mh-icono [nombre]="p.icono" [tamano]="17" /> {{ p.texto }}
              </button>
            }
          </div>
          <button type="button" class="boton ml-auto !px-4 !py-1.5 mb-2" [attr.aria-pressed]="avanzado()" title="Muestra reglas de clasificación, ediciones manuales, registro y controles técnicos de las fuentes." (click)="alternarAvanzado()"><mh-icono nombre="ajustes" [tamano]="15" /> Opciones avanzadas</button>
          <button type="button" class="boton !px-4 !py-1.5 mb-2" (click)="cliente.salir()"><mh-icono nombre="salir" [tamano]="15" /> Salir</button>
        </div>

        <section class="pt-8" role="tabpanel" [id]="'panel-' + activa()" [attr.aria-labelledby]="'pestana-' + activa()">
          @switch (activa()) {
            @case ('servicios') { <mh-pestana-servicios /> }
            @case ('fuentes') { <mh-pestana-fuentes [avanzado]="avanzado()" /> }
            @case ('reglas') { <mh-pestana-reglas /> }
            @case ('edicion') { <mh-pestana-edicion /> }
            @case ('registro') { <mh-pestana-registro /> }
          }
        </section>
      }
    </div>

    <div class="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4" role="status" aria-live="polite">
      @if (interaccion.aviso(); as a) {
        <p class="pointer-events-auto flex max-w-xl items-start gap-3 rounded-mh-lg border px-4 py-3 text-sm shadow-xl shadow-black/20" [class]="a.tono === 'exito' ? 'border-mh-success/50 bg-mh-surface text-mh-text' : 'border-mh-error/60 bg-mh-surface text-mh-text'">
          <span [class]="a.tono === 'exito' ? 'text-mh-success' : 'text-mh-error'"><mh-icono [nombre]="a.tono === 'exito' ? 'correcto' : 'alerta'" [tamano]="18" /></span>
          {{ a.texto }}
        </p>
      }
    </div>
    <mh-dialogo-confirmacion />
  `,
})
export class Admin implements OnDestroy {
  protected readonly cliente = inject(ClienteAdmin);
  protected readonly interaccion = inject(InteraccionAdmin);
  private readonly meta = inject(Meta);
  protected readonly pestanas = pestanas;
  protected readonly activa = signal<Pestana>('fuentes');
  protected readonly avanzado = signal(false);
  protected readonly visibles = computed(() => pestanas.filter((p) => this.avanzado() || !p.avanzada));
  protected readonly entrando = signal(false);
  protected readonly errorAcceso = signal<string | null>(null);
  protected readonly entorno = ENTORNO;
  protected readonly urlApi = URL_API;
  private readonly botones = viewChildren<ElementRef<HTMLButtonElement>>('botonPestana');

  constructor() {
    // Ni buscadores ni vistas previas: la página existe, pero no se indexa.
    this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
  }

  ngOnDestroy(): void {
    this.meta.removeTag('name="robots"');
  }

  async entrar(token: string): Promise<void> {
    this.entrando.set(true);
    this.errorAcceso.set(null);
    try {
      await this.cliente.entrar(token.trim());
    } catch (e) {
      this.errorAcceso.set(mensajeDeError(e));
    } finally {
      this.entrando.set(false);
    }
  }

  /** Al ocultar las opciones avanzadas, si estabas en una pestaña avanzada se vuelve a Noticias. */
  protected alternarAvanzado(): void {
    this.avanzado.update((v) => !v);
    if (!this.avanzado() && pestanas.find((p) => p.id === this.activa())?.avanzada) this.activa.set('fuentes');
  }

  /** Flechas, Inicio y Fin entre pestañas (patrón WAI-ARIA de tabs). */
  protected teclado(evento: KeyboardEvent): void {
    const lista = this.visibles();
    const i = lista.findIndex((p) => p.id === this.activa());
    const destino = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: lista.length - 1 }[evento.key];
    if (destino === undefined) return;
    evento.preventDefault();
    const j = (destino + lista.length) % lista.length;
    this.activa.set(lista[j]?.id ?? 'fuentes');
    this.botones()[j]?.nativeElement.focus();
  }
}
