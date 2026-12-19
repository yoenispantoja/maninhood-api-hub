import { Component, inject, signal } from '@angular/core';
import { Icono, iconoDeServicio } from '../../compartido/icono';
import { ClienteAdmin, mensajeDeError } from './cliente-admin';
import type { Ciclo, Ficha } from './tipos';
import { Chip, InteraccionAdmin, chipCiclo, fechaCorta } from './ui';

/** Campos de la ficha que el panel no reenvía al guardar (los pone la API). */
const CONTEXTO = ['id', 'ciclo', 'actualizadoEn', 'contratoRegistrado', 'filtrosDisponibles', 'transiciones'] as const;

const textoTransicion: Record<Ciclo, string> = {
  borrador: 'Volver a borrador',
  en_pruebas: 'Pasar a pruebas',
  publicado: 'Publicar',
  pausado: 'Pausar',
};

/** Fichas de servicio: ciclo de vida, visibilidad y edición de lo que ve el público. */
@Component({
  selector: 'mh-pestana-servicios',
  imports: [Chip, Icono],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 class="text-xl">Fichas de servicio</h2>
        <p class="mt-1 max-w-3xl text-sm text-mh-text-muted">Cada ficha decide si el servicio existe para el público, qué filtros admite y cómo aparece en el catálogo y en OpenAPI. Publicar regenera ambos al instante.</p>
      </div>
      <button type="button" class="boton" (click)="cargar()" [disabled]="cargando()"><mh-icono nombre="recargar" [tamano]="16" /> Actualizar</button>
    </div>

    <ul class="mt-6 grid gap-4 xl:grid-cols-2" aria-label="Fichas de servicio">
      @for (f of fichas(); track f.id) {
        <li class="rounded-mh-lg border border-mh-border-subtle bg-mh-surface p-5 transition-colors hover:border-mh-primary/60">
          <div class="flex items-start gap-4">
            <span class="inline-flex size-11 shrink-0 items-center justify-center rounded-mh-md bg-mh-surface-raised text-mh-primary"><mh-icono [nombre]="iconos[f.id] ?? 'modulos'" [tamano]="22" /></span>
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="text-base">{{ f.nombre }}</h3>
                <code class="text-xs text-mh-text-muted">/v1/{{ f.id }}</code>
              </div>
              <div class="mt-2 flex flex-wrap gap-1.5">
                <mh-chip [texto]="chipCiclo[f.ciclo].texto" [tono]="chipCiclo[f.ciclo].tono" [icono]="chipCiclo[f.ciclo].icono" />
                <mh-chip [texto]="textoVisibilidad[f.visibilidad]" [icono]="f.visibilidad === 'oculto' ? 'prohibido' : 'ojo'" />
                <mh-chip [texto]="textoOrigen[f.origen]" icono="base" />
                @if (f.datosDePrueba) {
                  <mh-chip texto="Datos de prueba" tono="aviso" icono="probeta" />
                }
                @if (!f.contratoRegistrado) {
                  <mh-chip texto="Sin contrato" tono="error" icono="alerta" />
                }
              </div>
              <p class="mt-3 text-sm leading-relaxed text-mh-text-muted">{{ f.descripcion }}</p>
              <p class="mt-2 text-xs text-mh-text-muted">Fuente: {{ f.fuente.nombre }} · {{ f.fuente.licencia }} · actualizada {{ fecha(f.actualizadoEn) }}</p>
            </div>
          </div>
          <div class="mt-4 flex flex-wrap gap-2 border-t border-mh-border-subtle pt-4">
            @for (t of f.transiciones; track t) {
              <button type="button" class="boton !px-4 !py-1.5" [class.boton-principal]="t === 'publicado'" (click)="cambiarCiclo(f, t)" [disabled]="ocupado() === f.id">{{ textoTransicion[t] }}</button>
            }
            <button type="button" class="boton !px-4 !py-1.5 ml-auto" (click)="editar(f)" [attr.aria-expanded]="editando()?.id === f.id"><mh-icono nombre="lapiz" [tamano]="15" /> Editar</button>
          </div>

          @if (editando()?.id === f.id && borradorEdicion(); as b) {
            <form class="mt-4 grid gap-4 rounded-mh-md bg-mh-surface-muted p-4 sm:grid-cols-2" (submit)="$event.preventDefault(); guardar(f)">
              <div class="sm:col-span-2">
                <label class="etiqueta" [for]="'nombre-' + f.id">Nombre</label>
                <input class="campo" [id]="'nombre-' + f.id" [value]="b.nombre" maxlength="80" required (input)="cambiar('nombre', $any($event.target).value)" />
              </div>
              <div class="sm:col-span-2">
                <label class="etiqueta" [for]="'desc-' + f.id">Descripción pública</label>
                <textarea class="campo" [id]="'desc-' + f.id" rows="3" maxlength="400" (input)="cambiar('descripcion', $any($event.target).value)">{{ b.descripcion }}</textarea>
              </div>
              <div>
                <label class="etiqueta" [for]="'vis-' + f.id">Visibilidad en el catálogo</label>
                <select class="campo" [id]="'vis-' + f.id" (change)="cambiar('visibilidad', $any($event.target).value)">
                  @for (v of visibilidades; track v) {
                    <option [value]="v" [selected]="b.visibilidad === v">{{ textoVisibilidad[v] }}</option>
                  }
                </select>
              </div>
              <div class="flex items-end gap-6">
                <label class="flex items-center gap-2 text-sm"><input type="checkbox" [checked]="b.datosDePrueba" (change)="cambiar('datosDePrueba', $any($event.target).checked)" /> Datos de prueba</label>
                <label class="flex items-center gap-2 text-sm"><input type="checkbox" [checked]="b.widget" (change)="cambiar('widget', $any($event.target).checked)" /> Widget</label>
              </div>
              <fieldset class="sm:col-span-2">
                <legend class="etiqueta">Filtros públicos habilitados</legend>
                <div class="flex flex-wrap gap-x-5 gap-y-2">
                  @for (filtro of f.filtrosDisponibles; track filtro) {
                    <label class="flex items-center gap-2 font-mono text-sm"><input type="checkbox" [checked]="b.filtros.includes(filtro)" (change)="alternarFiltro(filtro, $any($event.target).checked)" /> {{ filtro }}</label>
                  } @empty {
                    <span class="text-sm text-mh-text-muted">El contrato no define filtros.</span>
                  }
                </div>
              </fieldset>
              <div class="flex flex-wrap justify-end gap-2 sm:col-span-2">
                <button type="button" class="boton" (click)="editando.set(null)">Cancelar</button>
                <button type="submit" class="boton-principal" [disabled]="ocupado() === f.id">Guardar ficha</button>
              </div>
            </form>
          }
        </li>
      } @empty {
        <li class="rounded-mh-lg border border-dashed border-mh-border p-8 text-center text-mh-text-muted">{{ cargando() ? 'Cargando fichas…' : 'No hay fichas.' }}</li>
      }
    </ul>
  `,
})
export class PestanaServicios {
  private readonly cliente = inject(ClienteAdmin);
  private readonly interaccion = inject(InteraccionAdmin);
  protected readonly fichas = signal<Ficha[]>([]);
  protected readonly cargando = signal(false);
  protected readonly ocupado = signal<string | null>(null);
  protected readonly editando = signal<Ficha | null>(null);
  protected readonly borradorEdicion = signal<Omit<Ficha, (typeof CONTEXTO)[number]> | null>(null);
  protected readonly iconos = iconoDeServicio;
  protected readonly chipCiclo = chipCiclo;
  protected readonly textoTransicion = textoTransicion;
  protected readonly visibilidades = ['oculto', 'proximamente', 'visible'] as const;
  protected readonly textoVisibilidad = { oculto: 'Oculto', proximamente: 'Próximamente', visible: 'Visible' } as const;
  protected readonly textoOrigen = { catalogo: 'Catálogo propio', calculo: 'Cálculo local', externa: 'Fuente externa', recopilacion: 'Recopilación' } as const;
  protected readonly fecha = fechaCorta;

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      this.fichas.set(await this.cliente.pedir<Ficha[]>('GET', '/servicios'));
    } catch (e) {
      this.interaccion.avisar('error', mensajeDeError(e));
    } finally {
      this.cargando.set(false);
    }
  }

  async cambiarCiclo(f: Ficha, destino: Ciclo): Promise<void> {
    const delicado = destino === 'publicado' || destino === 'pausado';
    if (delicado) {
      const ok = await this.interaccion.confirmar({
        titulo: `${textoTransicion[destino]} «${f.nombre}»`,
        mensaje:
          destino === 'publicado'
            ? `/v1/${f.id} empezará a responder a los consumidores y aparecerá en el catálogo y en OpenAPI.`
            : `/v1/${f.id} responderá 503 (servicio suspendido) hasta que vuelvas a publicarlo.`,
        accion: textoTransicion[destino],
        peligro: destino === 'pausado',
      });
      if (!ok) return;
    }
    await this.ejecutar(f.id, () => this.cliente.pedir<Ficha>('POST', `/servicios/${f.id}/ciclo`, { destino }), `«${f.nombre}»: ${chipCiclo[destino].texto.toLowerCase()}.`);
  }

  editar(f: Ficha): void {
    if (this.editando()?.id === f.id) {
      this.editando.set(null);
      return;
    }
    const datos = Object.fromEntries(Object.entries(f).filter(([k]) => !(CONTEXTO as readonly string[]).includes(k))) as Omit<Ficha, (typeof CONTEXTO)[number]>;
    this.borradorEdicion.set(structuredClone(datos));
    this.editando.set(f);
  }

  cambiar<K extends 'nombre' | 'descripcion' | 'visibilidad' | 'datosDePrueba' | 'widget'>(campo: K, valor: Ficha[K]): void {
    this.borradorEdicion.update((b) => (b ? { ...b, [campo]: valor } : b));
  }

  alternarFiltro(filtro: string, activo: boolean): void {
    this.borradorEdicion.update((b) => (b ? { ...b, filtros: activo ? [...b.filtros, filtro] : b.filtros.filter((x) => x !== filtro) } : b));
  }

  async guardar(f: Ficha): Promise<void> {
    const datos = this.borradorEdicion();
    if (!datos) return;
    const ok = await this.ejecutar(f.id, () => this.cliente.pedir<Ficha>('PUT', `/servicios/${f.id}`, datos), `Ficha «${datos.nombre}» guardada.`);
    if (ok) this.editando.set(null);
  }

  private async ejecutar(id: string, accion: () => Promise<Ficha>, exito: string): Promise<boolean> {
    this.ocupado.set(id);
    try {
      const nueva = await accion();
      this.fichas.update((lista) => lista.map((x) => (x.id === id ? nueva : x)));
      this.interaccion.avisar('exito', exito);
      return true;
    } catch (e) {
      this.interaccion.avisar('error', mensajeDeError(e));
      return false;
    } finally {
      this.ocupado.set(null);
    }
  }
}
