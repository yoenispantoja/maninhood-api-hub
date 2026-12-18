import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CabeceraPagina } from '../compartido/cabecera-pagina';
import { consultaEjemplo } from '../compartido/ejemplos';
import { URL_API } from '../nucleo/configuracion';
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
      Prueba los servicios con tu <strong>clave pública</strong> (las privadas no funcionan desde el navegador, a propósito).
      La clave solo vive en esta pestaña. Sin clave, puedes ver una <button type="button" class="text-mh-mint underline" (click)="verEjemplo()">respuesta de ejemplo</button>.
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
          <input id="clave" class="campo font-mono" type="password" autocomplete="off" placeholder="mhhub_pub_…" (input)="clave.set($any($event.target).value)" />
        </div>
        <div>
          <label for="api" class="etiqueta">URL de la API</label>
          <input id="api" class="campo font-mono" [value]="urlApi()" (input)="urlApi.set($any($event.target).value)" />
        </div>
        <div class="md:col-span-2 flex flex-wrap items-center gap-3">
          <button type="submit" class="boton-principal" [disabled]="!clave() || enviando()">{{ enviando() ? 'Enviando…' : 'Enviar' }}</button>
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
      <p class="mt-6 text-sm text-mh-text-muted">¿Sin clave? <a routerLink="/acceso">Cómo obtenerla</a>. En local, <code>npm run semilla</code> crea una clave pública para <code>http://localhost:4200</code>.</p>
    </div>
  `,
})
export class Consola {
  protected readonly contrato = inject(ServicioContrato);
  protected readonly slug = signal('hora');
  protected readonly consulta = signal('zonas=America/Havana,Europe/Madrid');
  protected readonly clave = signal('');
  protected readonly urlApi = signal(URL_API);
  protected readonly enviando = signal(false);
  protected readonly resultado = signal<Resultado | null>(null);
  protected readonly aviso = signal('');
  protected readonly urlCompleta = computed(() => `${this.urlApi()}/v1/${this.slug()}${this.consulta() ? `?${this.consulta()}` : ''}`);

  constructor() {
    this.contrato.cargar();
  }

  protected elegir(slug: string): void {
    this.slug.set(slug);
    const operacion = this.contrato.operacion(slug);
    this.consulta.set(operacion ? consultaEjemplo(operacion) : '');
    this.resultado.set(null);
  }

  protected verEjemplo(): void {
    this.aviso.set('Ejemplo ilustrativo (fixture): no es una respuesta real de la API.');
    this.resultado.set({
      estado: 200,
      ms: 0,
      cabeceras: [['X-Cuota-Restante', '199']],
      cuerpo: JSON.stringify(
        {
          exito: true,
          datos: [{ zona: 'Europe/Madrid', fecha: '2026-12-18', hora: '14:30:05', desplazamientoUtc: '+01:00', diaSemana: 'viernes' }],
          metadatos: { servicio: 'hora', version: '1', fuentes: [{ nombre: 'ManinHood (cálculo local)' }], desactualizado: false, versionDatos: 'calculo-local' },
        },
        null,
        2,
      ),
    });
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
      this.aviso.set('No hubo respuesta legible. Comprueba que la API esté en marcha, que la clave sea pública y que este origen esté autorizado para ella.');
    } finally {
      this.enviando.set(false);
    }
  }
}
