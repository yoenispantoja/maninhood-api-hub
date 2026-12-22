import { CUSTOM_ELEMENTS_SCHEMA, Component, type ElementRef, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BloqueCodigo } from '../compartido/bloque-codigo';
import { CabeceraPagina } from '../compartido/cabecera-pagina';
import { cargarWidgets } from '../compartido/cargar-widgets';
import { ServicioClavePortal } from '../nucleo/clave-portal';

type Tipo = 'hora' | 'divisas' | 'efemerides';

const filtrosPorTipo: Record<Tipo, { nombre: string; etiqueta: string; defecto: string; ayuda: string }[]> = {
  hora: [{ nombre: 'zonas', etiqueta: 'Zonas IANA', defecto: 'America/Havana,Europe/Madrid', ayuda: 'Hasta 4, separadas por comas.' }],
  divisas: [
    { nombre: 'base', etiqueta: 'Moneda extranjera', defecto: 'USD', ayuda: 'Una de las 13 que publica el BCC (ISO 4217) o MLC en el mercado informal; el resultado son CUP por unidad.' },
    { nombre: 'mercado', etiqueta: 'Mercado (vacío = todos)', defecto: '', ayuda: 'oficial-cuba (BCC), informal-cuba (referencia de CiberCuba, no oficial) o vacío para ambos; cada fila indica su tipo.' },
  ],
  efemerides: [
    { nombre: 'dia', etiqueta: 'Día', defecto: String(new Date().getDate()), ayuda: '1–31.' },
    { nombre: 'mes', etiqueta: 'Mes', defecto: String(new Date().getMonth() + 1), ayuda: '1–12.' },
    { nombre: 'tipo-efemeride', etiqueta: 'Lista (vacío = destacadas)', defecto: '', ayuda: 'destacadas, acontecimientos, nacimientos, fallecimientos o cuba.' },
    { nombre: 'cantidad', etiqueta: 'Cantidad', defecto: '5', ayuda: '1–10.' },
  ],
};

/** Aviso honesto cuando no hay ninguna clave pública con la que consultar. */
function nodoSinClave(): HTMLElement {
  const p = document.createElement('p');
  p.textContent = 'Vista previa no disponible: escribe una clave pública para consultar la API.';
  return p;
}

/** Escapa valores para insertarlos en atributos HTML del fragmento generado. */
export const escapar = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

@Component({
  selector: 'mh-configurador',
  imports: [RouterLink, BloqueCodigo, CabeceraPagina],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <mh-cabecera-pagina sobretitulo="Widgets" titulo="Configurar widget">Elige el tipo, ajusta los filtros y copia el fragmento listo para incrustar.</mh-cabecera-pagina>
    <div class="contenedor py-10">
      <p class="text-sm"><a routerLink="/widgets">Widgets</a> / Configurador</p>
      <div class="mt-6 grid gap-10 lg:grid-cols-[22rem_1fr]">
        <form class="grid content-start gap-4" (submit)="$event.preventDefault()">
          <div>
            <label class="etiqueta" for="tipo">Tipo</label>
            <select id="tipo" class="campo" (change)="tipoElegido.set($any($event.target).value)">
              @for (t of tipos; track t) { <option [value]="t" [selected]="t === tipoActual()">{{ t }}</option> }
            </select>
          </div>
          @for (f of filtros(); track f.nombre) {
            <div>
              <label class="etiqueta" [for]="f.nombre">{{ f.etiqueta }}</label>
              <input class="campo" [id]="f.nombre" [value]="valor(f.nombre, f.defecto)" (input)="fijar(f.nombre, $any($event.target).value)" [attr.aria-describedby]="f.nombre + '-ayuda'" />
              <p class="mt-1 text-xs text-mh-text-muted" [id]="f.nombre + '-ayuda'">{{ f.ayuda }}</p>
            </div>
          }
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="etiqueta" for="tema">Tema</label>
              <select id="tema" class="campo" (change)="fijar('tema', $any($event.target).value)">
                <option value="claro">Claro</option><option value="oscuro">Oscuro</option><option value="automatico">Automático</option>
              </select>
            </div>
            <div>
              <label class="etiqueta" for="distribucion">Distribución</label>
              <select id="distribucion" class="campo" (change)="fijar('distribucion', $any($event.target).value)">
                <option value="tarjeta">Tarjeta</option><option value="compacto">Compacto</option><option value="cintillo">Cintillo</option>
              </select>
            </div>
          </div>
          <div>
            <label class="etiqueta" for="color">Color de acento</label>
            <input id="color" type="color" class="h-10 w-20 rounded border border-mh-border" value="#0B7A70" (input)="fijar('color', $any($event.target).value)" />
            <p class="mt-1 text-xs text-mh-text-muted">Si no contrasta con texto blanco, el widget usa el verde por defecto.</p>
          </div>
          <div>
            <label class="etiqueta" for="clave">Clave pública (opcional)</label>
            <input id="clave" class="campo font-mono" type="password" autocomplete="off" placeholder="mhhub_pub_…" (change)="clave.set($any($event.target).value.trim())" />
            <p class="mt-1 text-xs text-mh-text-muted">La vista previa usa la clave pública del portal; escribe la tuya para probarla. El fragmento generado siempre lleva un marcador, nunca una clave.</p>
          </div>
        </form>
        <div class="min-w-0 space-y-6">
          <section aria-label="Vista previa">
            <div class="mb-3 flex gap-2">
              <button type="button" class="boton !py-1" [class.!border-mh-primary]="vista() === 'escritorio'" (click)="vista.set('escritorio')">Escritorio</button>
              <button type="button" class="boton !py-1" [class.!border-mh-primary]="vista() === 'movil'" (click)="vista.set('movil')">Móvil</button>
            </div>
            <div class="rounded-lg border border-dashed border-mh-border bg-mh-surface p-6">
              <div #previa [style.max-width]="vista() === 'movil' ? '360px' : '100%'"></div>
            </div>
          </section>
          <mh-bloque-codigo titulo="Pega esto en tu página" [codigo]="fragmento()" />
          <p class="text-sm text-mh-text-muted">Actualización: hora y divisas cada hora como mínimo; efemérides una vez al día. El widget solo consulta mientras es visible.</p>
        </div>
      </div>
    </div>
  `,
})
export class Configurador {
  readonly servicio = input<string>('hora');
  protected readonly tipos: Tipo[] = ['hora', 'divisas', 'efemerides'];
  protected readonly tipoElegido = signal<Tipo | null>(null);
  protected readonly tipoActual = computed<Tipo>(() => this.tipoElegido() ?? (this.tipos.includes(this.servicio() as Tipo) ? (this.servicio() as Tipo) : 'hora'));
  protected readonly filtros = computed(() => filtrosPorTipo[this.tipoActual()]);
  protected readonly valores = signal<Record<string, string>>({});
  protected readonly clave = signal('');
  protected readonly vista = signal<'escritorio' | 'movil'>('escritorio');
  private readonly clavePortal = inject(ServicioClavePortal);
  private readonly previa = viewChild.required<ElementRef<HTMLElement>>('previa');

  /** Atributos finales: estilo + filtros del tipo actual (los de otros tipos se descartan). */
  protected readonly atributos = computed(() => {
    const v = this.valores();
    const resultado: [string, string][] = [['tipo', this.tipoActual()]];
    for (const f of this.filtros()) {
      const valor = v[f.nombre] ?? f.defecto;
      if (valor !== '') resultado.push([f.nombre, valor]);
    }
    for (const nombre of ['tema', 'distribucion', 'color']) if (v[nombre]) resultado.push([nombre, v[nombre]]);
    return resultado;
  });

  protected readonly fragmento = computed(() => {
    const attrs = [['clave-publica', 'mhhub_pub_TU_CLAVE_PUBLICA'], ...this.atributos()]
      .map(([n, v]) => `  ${n}="${escapar(v ?? '')}"`)
      .join('\n');
    return `<script src="/widgets/v1.js" defer></script>\n<mh-hub-widget\n${attrs}>\n</mh-hub-widget>`;
  });

  constructor() {
    // Se recrea el elemento en cada cambio: reinicia su ciclo de vida igual que en una página real.
    effect(() => {
      const contenedor = this.previa().nativeElement;
      const atributos = this.atributos();
      const clave = this.clave();
      const portal = this.clavePortal.clave();
      void cargarWidgets().then(() => {
        const widget = document.createElement('mh-hub-widget');
        for (const [n, v] of atributos) widget.setAttribute(n, v);
        const efectiva = clave || portal;
        if (!efectiva) return contenedor.replaceChildren(nodoSinClave());
        widget.setAttribute('clave-publica', efectiva);
        contenedor.replaceChildren(widget);
      });
    });
  }

  protected valor(nombre: string, defecto: string): string {
    return this.valores()[nombre] ?? defecto;
  }

  protected fijar(nombre: string, valor: string): void {
    this.valores.update((v) => ({ ...v, [nombre]: valor }));
  }
}
