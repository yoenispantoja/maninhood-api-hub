import { Component, computed, inject, signal } from '@angular/core';
import { Icono } from '../../compartido/icono';
import { ClienteAdmin, mensajeDeError } from './cliente-admin';
import { categoriasNoticias, type Regla } from './tipos';
import { Chip, InteraccionAdmin } from './ui';

type DatosRegla = Omit<Regla, 'id'>;
const reglaVacia = (): DatosRegla => ({ tipo: 'palabra', valor: '', categoria: 'cuba', etiqueta: null, peso: 3, activa: true });

const ayudaTipo: Record<Regla['tipo'], string> = {
  palabra: 'Alternativas separadas por «|», como palabra completa, sin distinguir tildes ni mayúsculas; «*» final admite terminaciones (deportaci*).',
  fuente: 'Id de una fuente: todas sus noticias suman a la categoría.',
  exclusion: 'Alternativas como en «palabra»: el titular que coincida se descarta.',
};

/** Reglas transparentes de clasificación (sin IA): palabras, fuentes y exclusiones. */
@Component({
  selector: 'mh-pestana-reglas',
  imports: [Chip, Icono],
  template: `
    <div class="grid gap-8 xl:grid-cols-[minmax(0,1fr)_26rem]">
      <div>
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 class="text-xl">Reglas de clasificación</h2>
            <p class="mt-1 max-w-3xl text-sm text-mh-text-muted">Una noticia entra en una categoría cuando la suma de pesos de sus reglas llega a 2. Sin expresiones regulares libres: así un texto hostil no puede bloquear el motor.</p>
          </div>
          <div role="group" aria-label="Filtrar por tipo" class="flex gap-2">
            @for (t of tiposFiltro; track t.valor) {
              <button type="button" class="rounded-full border px-3 py-1.5 text-sm" [class]="tipo() === t.valor ? 'border-mh-primary bg-mh-primary text-mh-primary-foreground' : 'border-mh-border hover:border-mh-primary'" [attr.aria-pressed]="tipo() === t.valor" (click)="tipo.set(t.valor)">{{ t.texto }}</button>
            }
          </div>
        </div>
        <div class="mt-6 overflow-x-auto rounded-mh-lg border border-mh-border-subtle bg-mh-surface px-5 py-2">
          <table class="tabla min-w-[640px]">
            <caption class="sr-only">Reglas de clasificación</caption>
            <thead><tr><th scope="col">Tipo</th><th scope="col">Valor</th><th scope="col">Categoría</th><th scope="col">Etiqueta</th><th scope="col">Peso</th><th scope="col">Estado</th><th scope="col"><span class="sr-only">Acciones</span></th></tr></thead>
            <tbody>
              @for (r of filtradas(); track r.id) {
                <tr [class.opacity-60]="!r.activa">
                  <td><mh-chip [texto]="r.tipo" [tono]="r.tipo === 'exclusion' ? 'error' : r.tipo === 'fuente' ? 'info' : 'neutro'" /></td>
                  <td class="max-w-sm font-mono text-xs break-words">{{ r.valor }}</td>
                  <td>{{ r.categoria ?? '—' }}</td>
                  <td>{{ r.etiqueta ? '#' + r.etiqueta : '—' }}</td>
                  <td class="tabular-nums">{{ r.peso }}</td>
                  <td>{{ r.activa ? 'Activa' : 'Inactiva' }}</td>
                  <td class="whitespace-nowrap">
                    <button type="button" class="boton !px-2.5 !py-1 text-xs" (click)="editar(r)" [attr.aria-label]="'Editar regla ' + r.valor"><mh-icono nombre="lapiz" [tamano]="14" /></button>
                    <button type="button" class="boton ml-1 !px-2.5 !py-1 text-xs hover:!border-mh-error hover:!text-mh-error" (click)="borrar(r)" [attr.aria-label]="'Borrar regla ' + r.valor"><mh-icono nombre="papelera" [tamano]="14" /></button>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="7" class="py-8 text-center text-mh-text-muted">{{ cargando() ? 'Cargando reglas…' : 'Sin reglas de este tipo.' }}</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <form class="h-fit rounded-mh-lg border border-mh-border-subtle bg-mh-surface p-5 xl:sticky xl:top-24" (submit)="$event.preventDefault(); guardar()" aria-labelledby="titulo-regla">
        <h3 id="titulo-regla" class="text-base">{{ editandoId() ? 'Editar regla' : 'Nueva regla' }}</h3>
        <div class="mt-4 grid gap-4">
          <div>
            <label class="etiqueta" for="r-tipo">Tipo</label>
            <select class="campo" id="r-tipo" (change)="campo('tipo', $any($event.target).value)">
              @for (t of tipos; track t) {
                <option [value]="t" [selected]="datos().tipo === t">{{ t }}</option>
              }
            </select>
            <p class="mt-1 text-xs text-mh-text-muted">{{ ayudaTipo[datos().tipo] }}</p>
          </div>
          <div>
            <label class="etiqueta" for="r-valor">Valor</label>
            <input class="campo font-mono" id="r-valor" required minlength="2" maxlength="300" [value]="datos().valor" (input)="campo('valor', $any($event.target).value)" />
          </div>
          @if (datos().tipo !== 'exclusion') {
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="etiqueta" for="r-cat">Categoría</label>
                <select class="campo" id="r-cat" (change)="campo('categoria', $any($event.target).value)">
                  @for (c of categorias; track c) {
                    <option [value]="c" [selected]="datos().categoria === c">{{ c }}</option>
                  }
                </select>
              </div>
              <div>
                <label class="etiqueta" for="r-etq">Etiqueta (opcional)</label>
                <input class="campo font-mono" id="r-etq" pattern="[a-z0-9-]{2,30}" [value]="datos().etiqueta ?? ''" (input)="campo('etiqueta', $any($event.target).value || null)" />
              </div>
            </div>
          }
          <div class="grid grid-cols-2 items-end gap-3">
            <div>
              <label class="etiqueta" for="r-peso">Peso (1–10)</label>
              <input class="campo" id="r-peso" type="number" min="1" max="10" [value]="datos().peso" (input)="campo('peso', +$any($event.target).value)" />
            </div>
            <label class="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" [checked]="datos().activa" (change)="campo('activa', $any($event.target).checked)" /> Activa</label>
          </div>
          <div class="flex justify-end gap-2">
            @if (editandoId()) {
              <button type="button" class="boton" (click)="limpiar()">Cancelar</button>
            }
            <button type="submit" class="boton-principal"><mh-icono [nombre]="editandoId() ? 'marca' : 'mas'" [tamano]="16" /> {{ editandoId() ? 'Guardar' : 'Añadir regla' }}</button>
          </div>
        </div>
      </form>
    </div>
  `,
})
export class PestanaReglas {
  private readonly cliente = inject(ClienteAdmin);
  private readonly interaccion = inject(InteraccionAdmin);
  protected readonly reglas = signal<Regla[]>([]);
  protected readonly cargando = signal(false);
  protected readonly tipo = signal<Regla['tipo'] | ''>('');
  protected readonly datos = signal<DatosRegla>(reglaVacia());
  protected readonly editandoId = signal<string | null>(null);
  protected readonly categorias = categoriasNoticias;
  protected readonly tipos = ['palabra', 'fuente', 'exclusion'] as const;
  protected readonly ayudaTipo = ayudaTipo;
  protected readonly tiposFiltro: { valor: Regla['tipo'] | ''; texto: string }[] = [
    { valor: '', texto: 'Todas' },
    { valor: 'palabra', texto: 'Palabras' },
    { valor: 'fuente', texto: 'Fuentes' },
    { valor: 'exclusion', texto: 'Exclusiones' },
  ];
  protected readonly filtradas = computed(() => this.reglas().filter((r) => !this.tipo() || r.tipo === this.tipo()));

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      this.reglas.set(await this.cliente.pedir<Regla[]>('GET', '/reglas'));
    } catch (e) {
      this.interaccion.avisar('error', mensajeDeError(e));
    } finally {
      this.cargando.set(false);
    }
  }

  campo<K extends keyof DatosRegla>(clave: K, valor: DatosRegla[K]): void {
    this.datos.update((d) => {
      const nuevo = { ...d, [clave]: valor };
      // Una exclusión no clasifica: sin categoría ni etiqueta.
      if (nuevo.tipo === 'exclusion') return { ...nuevo, categoria: null, etiqueta: null };
      return nuevo.categoria === null ? { ...nuevo, categoria: 'cuba' } : nuevo;
    });
  }

  editar(r: Regla): void {
    const { id, ...datos } = r;
    this.editandoId.set(id);
    this.datos.set(datos);
  }

  limpiar(): void {
    this.editandoId.set(null);
    this.datos.set(reglaVacia());
  }

  async guardar(): Promise<void> {
    const id = this.editandoId();
    try {
      await this.cliente.pedir<Regla>(id ? 'PUT' : 'POST', id ? `/reglas/${id}` : '/reglas', this.datos());
      this.interaccion.avisar('exito', id ? 'Regla guardada. Se aplica en la próxima edición.' : 'Regla añadida. Se aplica en la próxima edición.');
      this.limpiar();
      await this.cargar();
    } catch (e) {
      this.interaccion.avisar('error', mensajeDeError(e));
    }
  }

  async borrar(r: Regla): Promise<void> {
    const ok = await this.interaccion.confirmar({ titulo: 'Borrar regla', mensaje: `Se elimina «${r.valor}». La próxima edición se clasificará sin ella.`, accion: 'Borrar', peligro: true });
    if (!ok) return;
    try {
      await this.cliente.pedir('DELETE', `/reglas/${r.id}`);
      this.reglas.update((l) => l.filter((x) => x.id !== r.id));
      this.interaccion.avisar('exito', 'Regla borrada.');
    } catch (e) {
      this.interaccion.avisar('error', mensajeDeError(e));
    }
  }
}
