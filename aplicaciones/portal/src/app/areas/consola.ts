import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CabeceraPagina } from '../compartido/cabecera-pagina';
import { consultaEjemplo, variantesDeConsulta } from '../compartido/ejemplos';
import { AYUDA_LOCAL, URL_API } from '../nucleo/configuracion';
import { ServicioClavePortal } from '../nucleo/clave-portal';
import { ServicioContrato } from '../nucleo/contrato';

interface Resultado {
  estado: number;
  cabeceras: [string, string][];
  cuerpo: string;
  ms: number;
}

/**
 * Consola de pruebas. Solo consulta cuando el usuario pulsa «Enviar», con la
 * clave que él mismo escribe: no hay clave demo compartida y la clave no se
 * guarda en ningún sitio (ni almacenamiento ni registro).
 */
@Component({
  selector: 'mh-consola',
  imports: [RouterLink, CabeceraPagina],
  template: `
    <mh-cabecera-pagina sobretitulo="Pruebas" titulo="Consola">
      Pulsa «Enviar» y obtén datos reales: la consola trae la clave pública del portal ya puesta y una consulta que funciona hoy.
      Puedes sustituirla por la tuya (las claves privadas no funcionan desde el navegador, a propósito); no se guarda en ningún sitio.
    </mh-cabecera-pagina>
    <div class="contenedor py-10">
      <form class="grid gap-5 rounded-lg border border-mh-border bg-mh-surface p-6 md:grid-cols-2" (submit)="$event.preventDefault(); enviar()">
        <div>
          <label for="servicio" class="etiqueta">Servicio</label>
          <select id="servicio" class="campo" (change)="elegir($any($event.target).value)">
            @for (o of contrato.operaciones(); track o.slug) {
              <option [value]="o.slug" [selected]="o.slug === slug()">{{ o.summary }} ({{ o.ruta }})</option>
            }
          </select>
        </div>
        <div>
          <label for="consulta" class="etiqueta">Consulta</label>
          <input id="consulta" class="campo font-mono" [value]="consulta()" (input)="consulta.set($any($event.target).value)" spellcheck="false" />
        </div>
        <div>
          <label for="clave" class="etiqueta">Clave pública</label>
          <input id="clave" class="campo font-mono" type="text" autocomplete="off" spellcheck="false" placeholder="mhhub_pub_…" [value]="clave()" (input)="clave.set($any($event.target).value)" />
          <p class="mt-1 text-xs text-mh-text-muted">Pública y limitada al origen del portal.</p>
        </div>
        <div>
          <label for="api" class="etiqueta">URL de la API</label>
          <input id="api" class="campo font-mono" [value]="urlApi()" (input)="urlApi.set($any($event.target).value)" />
        </div>
        @if (variantes().length) {
          <div class="md:col-span-2 flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Consultas de ejemplo">
            <span class="text-mh-text-muted">Prueba:</span>
            @for (v of variantes(); track v.texto) {
              <button type="button" class="boton !py-1" (click)="consulta.set(v.consulta)">{{ v.texto }}</button>
            }
          </div>
        }
        <div class="md:col-span-2 flex flex-wrap items-center gap-3">
          <button type="submit" class="boton-principal" [disabled]="!clave().trim() || enviando()">{{ enviando() ? 'Enviando…' : 'Enviar' }}</button>
          <code class="text-xs text-mh-text-muted break-all">GET {{ urlCompleta() }}</code>
        </div>
      </form>

      <section aria-live="polite" class="mt-8">
        @if (aviso()) {
          <p class="rounded-md border border-mh-warning p-4 text-sm">{{ aviso() }}</p>
        }
        @if (resultado(); as r) {
          <div class="rounded-lg border border-mh-border bg-mh-surface">
            <p class="border-b border-mh-border px-4 py-3 text-sm">
              <strong [class]="r.estado < 400 ? 'text-mh-success' : 'text-mh-error'">HTTP {{ r.estado || '—' }}</strong>
              @if (r.ms) { <span class="text-mh-text-muted"> · {{ r.ms }} ms</span> }
            </p>
            @if (r.cabeceras.length) {
              <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-b border-mh-border px-4 py-3 font-mono text-xs">
                @for (c of r.cabeceras; track c[0]) { <dt class="text-mh-text-muted">{{ c[0] }}</dt><dd class="break-all">{{ c[1] }}</dd> }
              </dl>
            }
            <pre class="overflow-x-auto bg-mh-code-background p-4 text-sm text-mh-code-text"><code>{{ r.cuerpo }}</code></pre>
          </div>
        }
      </section>
      <p class="mt-6 text-sm text-mh-text-muted">¿Quieres tu propia clave? <a routerLink="/acceso">Cómo obtenerla</a>. @if (!clave() && ayudaLocal) { {{ ayudaLocal.semilla }} }</p>
    </div>
  `,
})
export class Consola {
  protected readonly contrato = inject(ServicioContrato);
  protected readonly ayudaLocal = AYUDA_LOCAL;
  protected readonly slug = signal('hora');
  protected readonly consulta = signal('zonas=America/Havana,Europe/Madrid');
  private readonly clavePortal = inject(ServicioClavePortal);
  protected readonly clave = signal(this.clavePortal.clave() ?? '');
  protected readonly urlApi = signal(URL_API);
  protected readonly enviando = signal(false);
  protected readonly resultado = signal<Resultado | null>(null);
  protected readonly aviso = signal('');
  protected readonly variantes = computed(() => variantesDeConsulta(this.slug()));
  protected readonly urlCompleta = computed(() => `${this.urlApi()}/v1/${this.slug()}${this.consulta() ? `?${this.consulta()}` : ''}`);

  constructor() {
    this.contrato.cargar();
    // En local la clave llega de un archivo, tras crear el componente: se rellena sin pisar la del usuario.
    effect(() => {
      const portal = this.clavePortal.clave();
      if (portal && !untracked(this.clave)) this.clave.set(portal);
    });
  }

  protected elegir(slug: string): void {
    this.slug.set(slug);
    const operacion = this.contrato.operacion(slug);
    this.consulta.set(operacion ? consultaEjemplo(operacion) : '');
    this.resultado.set(null);
  }

  protected async enviar(): Promise<void> {
    this.enviando.set(true);
    this.aviso.set('');
    const inicio = performance.now();
    try {
      const respuesta = await fetch(this.urlCompleta(), { headers: { 'X-API-Key': this.clave().trim() } });
      const texto = await respuesta.text();
      let cuerpo = texto;
      try {
        cuerpo = JSON.stringify(JSON.parse(texto), null, 2);
      } catch {
        /* se muestra tal cual */
      }
      const visibles = ['etag', 'retry-after', 'x-id-peticion', 'x-cuota-limite', 'x-cuota-restante', 'x-cuota-reinicio'];
      this.resultado.set({
        estado: respuesta.status,
        ms: Math.round(performance.now() - inicio),
        cabeceras: [...respuesta.headers].filter(([n]) => visibles.includes(n)),
        cuerpo,
      });
    } catch {
      this.resultado.set(null);
      this.aviso.set('No hubo respuesta legible: la API no está disponible ahora mismo o este origen no está autorizado para la clave. Inténtalo de nuevo más tarde.');
    } finally {
      this.enviando.set(false);
    }
  }
}
