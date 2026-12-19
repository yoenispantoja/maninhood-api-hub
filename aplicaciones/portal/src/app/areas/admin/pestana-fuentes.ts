import { Component, computed, inject, signal } from '@angular/core';
import { Icono } from '../../compartido/icono';
import { ClienteAdmin, mensajeDeError } from './cliente-admin';
import { categoriasNoticias, type EstadoFuente, type Fuente, type Lectura, type ResultadoPrueba } from './tipos';
import { Chip, InteraccionAdmin, chipFuente, fechaCorta, tonoResultado, type Tono } from './ui';

type DatosFuente = Omit<Fuente, 'id' | 'estado' | 'esEjemplo' | 'robots' | 'robotsComprobadoEn' | 'ultimaLecturaEn' | 'actualizadoEn'>;

const fuenteVacia = (): DatosFuente => ({
  nombre: '',
  editor: '',
  urlFeed: 'https://',
  urlSitio: 'https://',
  urlTerminos: null,
  formato: 'auto',
  idioma: 'es',
  categorias: [],
  etiquetas: [],
  usoPermitido: 'titular_enlace',
  permiteImagen: false,
  frecuenciaMinutos: 60,
  notasTerminos: '',
});

const textoRobots: Record<Fuente['robots'], { texto: string; tono: Tono }> = {
  sin_comprobar: { texto: 'robots sin comprobar', tono: 'neutro' },
  permitido: { texto: 'robots permite', tono: 'exito' },
  bloqueado: { texto: 'robots bloquea', tono: 'error' },
  error: { texto: 'robots ilegible', tono: 'aviso' },
};

const accionesEstado: Record<EstadoFuente, { texto: string; peligro: boolean; mensaje: string }> = {
  aprobado: { texto: 'Aprobar', peligro: false, mensaje: 'La fuente entrará en el próximo ciclo de recopilación y sus titulares podrán publicarse. Confirma que revisaste sus términos de uso.' },
  rechazado: { texto: 'Rechazar', peligro: true, mensaje: 'La fuente no se leerá ni se publicará. Sus noticias ya recopiladas dejan de entrar en las ediciones.' },
  pausado: { texto: 'Pausar', peligro: true, mensaje: 'Se deja de leer la fuente y sus noticias salen de la próxima edición.' },
  pendiente: { texto: 'Devolver a pendiente', peligro: false, mensaje: 'La fuente queda en revisión: no se lee ni se publica.' },
};

/** Lleva a la vista el resultado recién pintado (queda bajo la tabla). */
const mostrar = (id: string) => setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }));

/** Registro de fuentes: revisión de términos, aprobación, prueba en seco y lecturas. */
@Component({
  selector: 'mh-pestana-fuentes',
  imports: [Chip, Icono],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 class="text-xl">Fuentes de noticias</h2>
        <p class="mt-1 max-w-3xl text-sm text-mh-text-muted">Solo feeds públicos (RSS, Atom o JSON Feed). Una fuente nueva entra <strong>pendiente</strong> y no se lee hasta aprobarla; aprobar exige registrar sus términos. «Probar» lee el feed en seco: no guarda ni publica.</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="boton" (click)="cargar()" [disabled]="cargando()"><mh-icono nombre="recargar" [tamano]="16" /> Actualizar</button>
        <button type="button" class="boton-principal" (click)="nueva()"><mh-icono nombre="mas" [tamano]="16" /> Nueva fuente</button>
      </div>
    </div>

    <div class="mt-6 flex flex-wrap items-end gap-4">
      <div class="min-w-60 flex-1">
        <label for="buscar-fuente" class="etiqueta">Buscar</label>
        <input id="buscar-fuente" type="search" class="campo" placeholder="Nombre, editor o id" (input)="texto.set($any($event.target).value)" />
      </div>
      <div role="group" aria-label="Filtrar por estado" class="flex flex-wrap gap-2">
        @for (e of filtrosEstado; track e.valor) {
          <button type="button" class="rounded-full border px-3 py-1.5 text-sm transition-colors" [class]="filtro() === e.valor ? 'border-mh-primary bg-mh-primary text-mh-primary-foreground' : 'border-mh-border hover:border-mh-primary'" [attr.aria-pressed]="filtro() === e.valor" (click)="filtro.set(e.valor)">
            {{ e.texto }} <span class="tabular-nums opacity-75">{{ cuenta(e.valor) }}</span>
          </button>
        }
      </div>
    </div>

    @if (formulario(); as fm) {
      <form class="mt-6 grid gap-4 rounded-mh-lg border border-mh-primary/40 bg-mh-surface p-5 md:grid-cols-2 xl:grid-cols-4" (submit)="$event.preventDefault(); guardar()" aria-labelledby="titulo-form-fuente">
        <h3 id="titulo-form-fuente" class="text-base md:col-span-2 xl:col-span-4">{{ fm.id ? 'Editar «' + fm.datos.nombre + '»' : 'Nueva fuente (quedará pendiente)' }}</h3>
        @if (!fm.id) {
          <div>
            <label class="etiqueta" for="f-id">Id (minúsculas y guiones)</label>
            <input class="campo font-mono" id="f-id" required pattern="[a-z][a-z0-9-]{1,39}" (input)="idNueva.set($any($event.target).value)" />
          </div>
        }
        <div><label class="etiqueta" for="f-nombre">Nombre</label><input class="campo" id="f-nombre" required [value]="fm.datos.nombre" (input)="campo('nombre', $any($event.target).value)" /></div>
        <div><label class="etiqueta" for="f-editor">Editor</label><input class="campo" id="f-editor" required [value]="fm.datos.editor" (input)="campo('editor', $any($event.target).value)" /></div>
        <div class="md:col-span-2"><label class="etiqueta" for="f-feed">URL del feed (https, URL final sin redirecciones)</label><input class="campo font-mono" id="f-feed" type="url" required [value]="fm.datos.urlFeed" (input)="campo('urlFeed', $any($event.target).value)" /></div>
        <div class="md:col-span-2"><label class="etiqueta" for="f-sitio">Sitio</label><input class="campo font-mono" id="f-sitio" type="url" required [value]="fm.datos.urlSitio" (input)="campo('urlSitio', $any($event.target).value)" /></div>
        <div class="md:col-span-2"><label class="etiqueta" for="f-terminos">URL de los términos de uso</label><input class="campo font-mono" id="f-terminos" type="url" [value]="fm.datos.urlTerminos ?? ''" (input)="campo('urlTerminos', $any($event.target).value || null)" /></div>
        <div>
          <label class="etiqueta" for="f-uso">Uso permitido</label>
          <select class="campo" id="f-uso" (change)="campo('usoPermitido', $any($event.target).value)">
            <option value="titular_enlace" [selected]="fm.datos.usoPermitido === 'titular_enlace'">Titular y enlace</option>
            <option value="titular_enlace_resumen" [selected]="fm.datos.usoPermitido === 'titular_enlace_resumen'">Titular, enlace y extracto</option>
          </select>
        </div>
        <div>
          <label class="etiqueta" for="f-formato">Formato</label>
          <select class="campo" id="f-formato" (change)="campo('formato', $any($event.target).value)">
            @for (fo of formatos; track fo) {
              <option [value]="fo" [selected]="fm.datos.formato === fo">{{ fo }}</option>
            }
          </select>
        </div>
        <div><label class="etiqueta" for="f-idioma">Idioma (ISO 639-1)</label><input class="campo" id="f-idioma" required pattern="[a-z]{2}" [value]="fm.datos.idioma" (input)="campo('idioma', $any($event.target).value)" /></div>
        <div><label class="etiqueta" for="f-frecuencia">Leer cada (min)</label><input class="campo" id="f-frecuencia" type="number" min="30" max="1440" [value]="fm.datos.frecuenciaMinutos" (input)="campo('frecuenciaMinutos', +$any($event.target).value)" /></div>
        <fieldset class="md:col-span-2 xl:col-span-3">
          <legend class="etiqueta">Pistas de categoría (máx. 4)</legend>
          <div class="flex flex-wrap gap-x-4 gap-y-2">
            @for (c of categorias; track c) {
              <label class="flex items-center gap-1.5 text-sm"><input type="checkbox" [checked]="fm.datos.categorias.includes(c)" (change)="alternarCategoria(c, $any($event.target).checked)" /> {{ c }}</label>
            }
          </div>
        </fieldset>
        <label class="flex items-center gap-2 self-end text-sm"><input type="checkbox" [checked]="fm.datos.permiteImagen" (change)="campo('permiteImagen', $any($event.target).checked)" /> Los términos permiten la imagen del feed</label>
        <div class="md:col-span-2 xl:col-span-4">
          <label class="etiqueta" for="f-notas">Qué permiten los términos (resumen y evidencia; ≥ 20 caracteres para aprobar)</label>
          <textarea class="campo" id="f-notas" rows="3" maxlength="2000" (input)="campo('notasTerminos', $any($event.target).value)">{{ fm.datos.notasTerminos }}</textarea>
        </div>
        <div class="flex flex-wrap justify-end gap-2 md:col-span-2 xl:col-span-4">
          <button type="button" class="boton" (click)="formulario.set(null)">Cancelar</button>
          <button type="submit" class="boton-principal">{{ fm.id ? 'Guardar cambios' : 'Registrar pendiente' }}</button>
        </div>
      </form>
    }

    <div class="mt-6 overflow-x-auto rounded-mh-lg border border-mh-border-subtle bg-mh-surface px-5 py-2">
      <table class="tabla min-w-[1100px]">
        <caption class="sr-only">Fuentes registradas</caption>
        <thead>
          <tr><th scope="col">Fuente</th><th scope="col">Estado</th><th scope="col">Uso</th><th scope="col">Categorías</th><th scope="col">Última lectura</th><th scope="col">Acciones</th></tr>
        </thead>
        <tbody>
          @for (f of filtradas(); track f.id) {
            <tr [class.bg-mh-surface-muted]="seleccion() === f.id">
              <td class="py-3">
                <div class="font-medium">{{ f.nombre }} @if (f.esEjemplo) { <mh-chip texto="ejemplo" tono="info" icono="probeta" /> }</div>
                <div class="mt-0.5 text-xs text-mh-text-muted">{{ f.editor }} · <code>{{ f.id }}</code></div>
                <a class="mt-0.5 block max-w-sm truncate font-mono text-xs" [href]="f.urlFeed" target="_blank" rel="noopener noreferrer nofollow">{{ f.urlFeed }}</a>
              </td>
              <td>
                <div class="flex flex-col items-start gap-1">
                  <mh-chip [texto]="chipFuente[f.estado].texto" [tono]="chipFuente[f.estado].tono" [icono]="chipFuente[f.estado].icono" />
                  <mh-chip [texto]="textoRobots[f.robots].texto" [tono]="textoRobots[f.robots].tono" icono="radar" />
                </div>
              </td>
              <td class="text-xs">
                {{ f.usoPermitido === 'titular_enlace' ? 'Titular + enlace' : 'Titular + enlace + extracto' }}
                <div class="text-mh-text-muted">{{ f.permiteImagen ? 'con imagen' : 'sin imagen' }} · cada {{ f.frecuenciaMinutos }} min</div>
                @if (f.urlTerminos) {
                  <a [href]="f.urlTerminos" target="_blank" rel="noopener noreferrer nofollow">Términos</a>
                } @else {
                  <span class="text-mh-warning">Términos sin registrar</span>
                }
              </td>
              <td class="text-xs">{{ f.categorias.join(', ') || '—' }}</td>
              <td class="whitespace-nowrap text-xs">{{ fecha(f.ultimaLecturaEn) }}</td>
              <td>
                <div class="flex flex-wrap gap-1.5">
                  <button type="button" class="boton !px-3 !py-1 text-xs" (click)="probar(f)" [disabled]="ocupado() === f.id"><mh-icono nombre="probeta" [tamano]="14" /> Probar</button>
                  <button type="button" class="boton !px-3 !py-1 text-xs" (click)="verLecturas(f)"><mh-icono nombre="lista" [tamano]="14" /> Lecturas</button>
                  <button type="button" class="boton !px-3 !py-1 text-xs" (click)="editar(f)"><mh-icono nombre="lapiz" [tamano]="14" /> Editar</button>
                  @for (destino of destinos(f); track destino) {
                    <button type="button" class="boton !px-3 !py-1 text-xs" [class.!border-mh-success]="destino === 'aprobado'" [class.!text-mh-success]="destino === 'aprobado'" (click)="cambiarEstado(f, destino)" [disabled]="ocupado() === f.id">{{ accionesEstado[destino].texto }}</button>
                  }
                </div>
              </td>
            </tr>
          } @empty {
            <tr><td colspan="6" class="py-8 text-center text-mh-text-muted">{{ cargando() ? 'Cargando fuentes…' : 'Ninguna fuente coincide.' }}</td></tr>
          }
        </tbody>
      </table>
    </div>

    <div aria-live="polite">
      @if (prueba(); as p) {
        <section class="mt-8 rounded-mh-lg border border-mh-border-subtle bg-mh-surface p-5" aria-labelledby="titulo-prueba">
          <div class="flex flex-wrap items-center gap-3">
            <h3 id="titulo-prueba" class="text-base">Prueba en seco · {{ p.fuente.nombre }}</h3>
            <mh-chip [texto]="p.resultado.replace('_', ' ')" [tono]="tonoResultado(p.resultado)" />
            <mh-chip [texto]="textoRobots[p.robots].texto" [tono]="textoRobots[p.robots].tono" icono="radar" />
            <span class="text-sm text-mh-text-muted">{{ p.formato ?? 'formato desconocido' }} · {{ p.leidos }} leídos · {{ p.llamadas }} llamadas</span>
            <button type="button" class="boton ml-auto !px-3 !py-1 text-xs" (click)="prueba.set(null)" aria-label="Cerrar resultado de la prueba"><mh-icono nombre="cerrar" [tamano]="14" /></button>
          </div>
          @if (p.error) {
            <p class="mt-3 rounded-mh-md border border-mh-error/40 bg-mh-error/10 px-3 py-2 text-sm text-mh-error">{{ p.error }}</p>
          }
          <div class="mt-5 grid gap-6 lg:grid-cols-[3fr_2fr]">
            <div>
              <h4 class="text-sm font-semibold">Aceptados ({{ p.aceptados.length }})</h4>
              <ol class="mt-2 divide-y divide-mh-border-subtle">
                @for (a of p.aceptados; track a.id) {
                  <li class="py-2.5">
                    <a [href]="a.enlace" target="_blank" rel="noopener noreferrer nofollow" class="font-medium">{{ a.titulo }}</a>
                    @if (a.resumen) { <p class="mt-1 text-sm text-mh-text-muted">{{ a.resumen }}</p> }
                    <div class="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-mh-text-muted">
                      <span>{{ fecha(a.fechaPublicacion) }}</span>
                      @for (c of a.categorias; track c) { <mh-chip [texto]="c" tono="info" /> }
                      @for (e of a.etiquetas; track e) { <mh-chip [texto]="'#' + e" /> }
                    </div>
                  </li>
                } @empty {
                  <li class="py-3 text-sm text-mh-text-muted">Ninguno.</li>
                }
              </ol>
            </div>
            <div>
              <h4 class="text-sm font-semibold">Rechazados ({{ p.rechazados.length }})</h4>
              <ul class="mt-2 divide-y divide-mh-border-subtle">
                @for (r of p.rechazados; track $index) {
                  <li class="py-2.5 text-sm"><span class="block">{{ r.titulo || '(sin titular)' }}</span><span class="text-xs text-mh-warning">{{ r.motivo }}</span></li>
                } @empty {
                  <li class="py-3 text-sm text-mh-text-muted">Ninguno.</li>
                }
              </ul>
            </div>
          </div>
        </section>
      }

      @if (lecturas(); as l) {
        <section class="mt-8 rounded-mh-lg border border-mh-border-subtle bg-mh-surface p-5" aria-labelledby="titulo-lecturas">
          <div class="flex items-center gap-3">
            <h3 id="titulo-lecturas" class="text-base">Lecturas de {{ l.fuente }}</h3>
            <button type="button" class="boton ml-auto !px-3 !py-1 text-xs" (click)="lecturas.set(null)" aria-label="Cerrar lecturas"><mh-icono nombre="cerrar" [tamano]="14" /></button>
          </div>
          <div class="mt-3 overflow-x-auto">
            <table class="tabla">
              <thead><tr><th scope="col">Inicio</th><th scope="col">Modo</th><th scope="col">Resultado</th><th scope="col">Leídos</th><th scope="col">Aceptados</th><th scope="col">Rechazados</th><th scope="col">Llamadas</th><th scope="col">Error</th></tr></thead>
              <tbody>
                @for (x of l.filas; track x.id) {
                  <tr>
                    <td class="whitespace-nowrap">{{ fecha(x.inicio) }}</td><td>{{ x.modo }}</td>
                    <td><mh-chip [texto]="x.resultado.replace('_', ' ')" [tono]="tonoResultado(x.resultado)" /></td>
                    <td class="tabular-nums">{{ x.leidos }}</td><td class="tabular-nums">{{ x.aceptados }}</td><td class="tabular-nums">{{ x.rechazados }}</td><td class="tabular-nums">{{ x.llamadas }}</td>
                    <td class="text-xs text-mh-error">{{ x.error_sanitizado ?? '' }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="8" class="py-6 text-center text-mh-text-muted">Sin lecturas todavía.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }
    </div>
  `,
})
export class PestanaFuentes {
  private readonly cliente = inject(ClienteAdmin);
  private readonly interaccion = inject(InteraccionAdmin);
  protected readonly fuentes = signal<Fuente[]>([]);
  protected readonly cargando = signal(false);
  protected readonly ocupado = signal<string | null>(null);
  protected readonly seleccion = signal<string | null>(null);
  protected readonly texto = signal('');
  protected readonly filtro = signal<EstadoFuente | ''>('');
  protected readonly prueba = signal<ResultadoPrueba | null>(null);
  protected readonly lecturas = signal<{ fuente: string; filas: Lectura[] } | null>(null);
  protected readonly formulario = signal<{ id: string | null; datos: DatosFuente } | null>(null);
  protected readonly idNueva = signal('');
  protected readonly chipFuente = chipFuente;
  protected readonly textoRobots = textoRobots;
  protected readonly accionesEstado = accionesEstado;
  protected readonly tonoResultado = tonoResultado;
  protected readonly fecha = fechaCorta;
  protected readonly categorias = categoriasNoticias;
  protected readonly formatos = ['auto', 'rss', 'atom', 'jsonfeed'] as const;
  protected readonly filtrosEstado: { valor: EstadoFuente | ''; texto: string }[] = [
    { valor: '', texto: 'Todas' },
    { valor: 'pendiente', texto: 'Pendientes' },
    { valor: 'aprobado', texto: 'Aprobadas' },
    { valor: 'pausado', texto: 'Pausadas' },
    { valor: 'rechazado', texto: 'Rechazadas' },
  ];

  protected readonly filtradas = computed(() => {
    const q = this.texto().trim().toLowerCase();
    return this.fuentes().filter(
      (f) => (!this.filtro() || f.estado === this.filtro()) && (!q || `${f.id} ${f.nombre} ${f.editor}`.toLowerCase().includes(q)),
    );
  });

  constructor() {
    void this.cargar();
  }

  cuenta(estado: EstadoFuente | ''): number {
    return estado ? this.fuentes().filter((f) => f.estado === estado).length : this.fuentes().length;
  }

  destinos(f: Fuente): EstadoFuente[] {
    return (['aprobado', 'pausado', 'rechazado', 'pendiente'] as const).filter((d) => d !== f.estado && !(f.estado === 'pendiente' && d === 'pausado'));
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      this.fuentes.set(await this.cliente.pedir<Fuente[]>('GET', '/fuentes'));
    } catch (e) {
      this.interaccion.avisar('error', mensajeDeError(e));
    } finally {
      this.cargando.set(false);
    }
  }

  async probar(f: Fuente): Promise<void> {
    this.ocupado.set(f.id);
    this.seleccion.set(f.id);
    try {
      this.prueba.set(await this.cliente.pedir<ResultadoPrueba>('POST', `/fuentes/${f.id}/probar`));
      mostrar('titulo-prueba');
      void this.cargar(); // el resultado de robots se guarda en la fuente
    } catch (e) {
      this.interaccion.avisar('error', mensajeDeError(e));
    } finally {
      this.ocupado.set(null);
    }
  }

  async verLecturas(f: Fuente): Promise<void> {
    this.seleccion.set(f.id);
    try {
      const { lecturas } = await this.cliente.pedir<{ lecturas: Lectura[] }>('GET', `/ejecuciones?fuente=${encodeURIComponent(f.id)}&limite=30`);
      this.lecturas.set({ fuente: f.nombre, filas: lecturas });
      mostrar('titulo-lecturas');
    } catch (e) {
      this.interaccion.avisar('error', mensajeDeError(e));
    }
  }

  async cambiarEstado(f: Fuente, estado: EstadoFuente): Promise<void> {
    const a = accionesEstado[estado];
    const r = await this.interaccion.confirmar({ titulo: `${a.texto} «${f.nombre}»`, mensaje: a.mensaje, accion: a.texto, peligro: a.peligro, conMotivo: true });
    if (!r) return;
    this.ocupado.set(f.id);
    try {
      const nueva = await this.cliente.pedir<Fuente>('POST', `/fuentes/${f.id}/estado`, { estado, ...(r.motivo && { motivo: r.motivo }) });
      this.fuentes.update((l) => l.map((x) => (x.id === f.id ? nueva : x)));
      this.interaccion.avisar('exito', `«${f.nombre}»: ${chipFuente[estado].texto.toLowerCase()}.`);
    } catch (e) {
      this.interaccion.avisar('error', mensajeDeError(e));
    } finally {
      this.ocupado.set(null);
    }
  }

  nueva(): void {
    this.idNueva.set('');
    this.formulario.set({ id: null, datos: fuenteVacia() });
  }

  editar(f: Fuente): void {
    const { id, estado: _e, esEjemplo: _x, robots: _r, robotsComprobadoEn: _rc, ultimaLecturaEn: _u, actualizadoEn: _a, ...datos } = f;
    this.formulario.set({ id, datos: structuredClone(datos) });
  }

  campo<K extends keyof DatosFuente>(clave: K, valor: DatosFuente[K]): void {
    this.formulario.update((fm) => (fm ? { ...fm, datos: { ...fm.datos, [clave]: valor } } : fm));
  }

  alternarCategoria(c: string, activa: boolean): void {
    this.formulario.update((fm) => (fm ? { ...fm, datos: { ...fm.datos, categorias: activa ? [...fm.datos.categorias, c] : fm.datos.categorias.filter((x) => x !== c) } } : fm));
  }

  async guardar(): Promise<void> {
    const fm = this.formulario();
    if (!fm) return;
    try {
      if (fm.id) {
        const nueva = await this.cliente.pedir<Fuente>('PUT', `/fuentes/${fm.id}`, fm.datos);
        this.fuentes.update((l) => l.map((x) => (x.id === fm.id ? nueva : x)));
        this.interaccion.avisar('exito', nueva.estado === 'pendiente' ? 'Guardada. Vuelve a estar pendiente de revisión.' : 'Fuente guardada.');
      } else {
        const nueva = await this.cliente.pedir<Fuente>('POST', '/fuentes', { id: this.idNueva(), datos: fm.datos });
        this.fuentes.update((l) => [...l, nueva]);
        this.interaccion.avisar('exito', `«${nueva.nombre}» registrada como pendiente.`);
      }
      this.formulario.set(null);
    } catch (e) {
      this.interaccion.avisar('error', mensajeDeError(e));
    }
  }
}
