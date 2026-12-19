import { Component, inject, signal } from '@angular/core';
import { Icono } from '../../compartido/icono';
import { ENTORNO } from '../../nucleo/configuracion';
import { ClienteAdmin, mensajeDeError } from './cliente-admin';
import type { ResumenRecopilacion, VistaPrevia } from './tipos';
import { Chip, InteraccionAdmin, fechaCorta, tonoResultado } from './ui';

/** Operación del vertical de noticias: recopilar ahora, previsualizar y publicar la edición. */
@Component({
  selector: 'mh-pestana-edicion',
  imports: [Chip, Icono],
  template: `
    <h2 class="text-xl">Edición de noticias</h2>
    <p class="mt-1 max-w-3xl text-sm text-mh-text-muted">El cron recopila solo; aquí puedes forzar una pasada, revisar qué se publicaría y publicarlo. Cada acción tiene un enfriamiento para no castigar a las fuentes ni al presupuesto gratuito.</p>

    <ol class="mt-6 grid gap-4 lg:grid-cols-3">
      <li class="rounded-mh-lg border border-mh-border-subtle bg-mh-surface p-5">
        <span class="text-xs font-semibold uppercase tracking-[0.18em] text-mh-link">01 · Recopilar</span>
        <h3 class="mt-2 text-base">Leer las fuentes aprobadas</h3>
        <p class="mt-1 text-sm text-mh-text-muted">Respeta robots.txt, lectura condicional y presupuesto diario. Si entra algo nuevo, publica la edición.</p>
        <div class="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" class="boton-principal" (click)="recopilar()" [disabled]="ocupado() !== null"><mh-icono nombre="radar" [tamano]="16" /> Recopilar ahora</button>
          @if (local) {
            <label class="flex items-center gap-2 text-sm"><input type="checkbox" [checked]="forzar()" (change)="forzar.set($any($event.target).checked)" /> Saltar enfriamiento (solo local)</label>
          }
        </div>
      </li>
      <li class="rounded-mh-lg border border-mh-border-subtle bg-mh-surface p-5">
        <span class="text-xs font-semibold uppercase tracking-[0.18em] text-mh-link">02 · Construir</span>
        <h3 class="mt-2 text-base">Vista previa de la edición</h3>
        <p class="mt-1 text-sm text-mh-text-muted">Deduplica, clasifica con las reglas vigentes y muestra la portada sin escribir nada.</p>
        <button type="button" class="boton mt-4" (click)="previsualizar()" [disabled]="ocupado() !== null"><mh-icono nombre="ojo" [tamano]="16" /> Ver vista previa</button>
      </li>
      <li class="rounded-mh-lg border border-mh-border-subtle bg-mh-surface p-5">
        <span class="text-xs font-semibold uppercase tracking-[0.18em] text-mh-link">03 · Disponer</span>
        <h3 class="mt-2 text-base">Publicar en /v1/noticias</h3>
        <p class="mt-1 text-sm text-mh-text-muted">Escribe en KV los segmentos que cambiaron. Los consumidores lo ven en la siguiente petición.</p>
        <button type="button" class="boton mt-4" (click)="publicar()" [disabled]="ocupado() !== null"><mh-icono nombre="enviar" [tamano]="16" /> Publicar edición</button>
      </li>
    </ol>

    <div aria-live="polite">
      @if (resumen(); as r) {
        <section class="mt-8 rounded-mh-lg border border-mh-border-subtle bg-mh-surface p-5" aria-labelledby="titulo-resumen">
          <div class="flex flex-wrap items-center gap-3">
            <h3 id="titulo-resumen" class="text-base">Última recopilación</h3>
            <mh-chip [texto]="r.resultado" [tono]="tonoResultado(r.resultado)" />
            @if (r.motivo) { <span class="text-sm text-mh-text-muted">{{ r.motivo }}</span> }
            <span class="ml-auto text-sm text-mh-text-muted">{{ r.llamadas }} llamadas · {{ r.escrituras }} escrituras KV</span>
          </div>
          @if (r.fuentes.length) {
            <ul class="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              @for (f of r.fuentes; track f.id) {
                <li class="flex items-center justify-between gap-3 rounded-mh-md bg-mh-surface-muted px-3 py-2 text-sm">
                  <span class="truncate font-mono">{{ f.id }}</span>
                  <span class="flex items-center gap-2"><span class="tabular-nums text-mh-text-muted">+{{ f.aceptados }} / −{{ f.rechazados }}</span><mh-chip [texto]="f.resultado.replace('_', ' ')" [tono]="tonoResultado(f.resultado)" /></span>
                </li>
              }
            </ul>
          }
        </section>
      }

      @if (vista(); as v) {
        <section class="mt-8 rounded-mh-lg border border-mh-border-subtle bg-mh-surface p-5" aria-labelledby="titulo-vista">
          <div class="flex flex-wrap items-center gap-3">
            <h3 id="titulo-vista" class="text-base">Vista previa</h3>
            @if (v.esFixture) { <mh-chip texto="Incluye fuentes de ejemplo" tono="aviso" icono="probeta" /> }
          </div>
          <dl class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            @for (t of totales(v); track t.texto) {
              <div class="rounded-mh-md bg-mh-surface-muted px-4 py-3"><dt class="text-xs text-mh-text-muted">{{ t.texto }}</dt><dd class="mt-1 text-2xl font-bold tabular-nums">{{ t.valor }}</dd></div>
            }
          </dl>
          <div class="mt-5 flex flex-wrap gap-2">
            @for (s of v.segmentos; track s.segmento) {
              <mh-chip [texto]="s.segmento + ' · ' + s.noticias" [tono]="s.noticias ? 'info' : 'neutro'" />
            }
          </div>
          <h4 class="mt-6 text-sm font-semibold">Portada (primeras 20)</h4>
          <ol class="mt-2 divide-y divide-mh-border-subtle">
            @for (n of v.portada; track n.id) {
              <li class="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2.5">
                <a [href]="n.enlace" target="_blank" rel="noopener noreferrer nofollow" class="font-medium">{{ n.titulo }}</a>
                <span class="text-xs text-mh-text-muted">{{ n.fuente.nombre }} · {{ fecha(n.fechaPublicacion) }}</span>
                <span class="flex flex-wrap gap-1">
                  @for (c of n.categorias; track c) { <mh-chip [texto]="c" tono="info" /> }
                  @for (e of n.etiquetas; track e) { <mh-chip [texto]="'#' + e" /> }
                </span>
              </li>
            } @empty {
              <li class="py-4 text-sm text-mh-text-muted">La edición estaría vacía.</li>
            }
          </ol>
        </section>
      }
    </div>
  `,
})
export class PestanaEdicion {
  private readonly cliente = inject(ClienteAdmin);
  private readonly interaccion = inject(InteraccionAdmin);
  protected readonly local = ENTORNO === 'local';
  protected readonly ocupado = signal<'recopilar' | 'vista' | 'publicar' | null>(null);
  protected readonly forzar = signal(false);
  protected readonly resumen = signal<ResumenRecopilacion | null>(null);
  protected readonly vista = signal<VistaPrevia | null>(null);
  protected readonly tonoResultado = tonoResultado;
  protected readonly fecha = fechaCorta;

  totales(v: VistaPrevia): { texto: string; valor: number }[] {
    return [
      { texto: 'Recopiladas', valor: v.totales.recopiladas },
      { texto: 'Duplicadas', valor: v.totales.duplicadas },
      { texto: 'Excluidas', valor: v.totales.excluidas },
      { texto: 'Publicables', valor: v.totales.publicadas },
    ];
  }

  async recopilar(): Promise<void> {
    await this.accion('recopilar', async () => {
      const r = await this.cliente.pedir<ResumenRecopilacion>('POST', '/noticias/ejecutar', this.forzar() && this.local ? { forzar: true } : {});
      this.resumen.set(r);
      this.interaccion.avisar('exito', r.resultado === 'completada' ? `Recopilación completada: ${r.fuentes.length} fuentes leídas.` : `Recopilación omitida: ${r.motivo ?? ''}`);
    });
  }

  async previsualizar(): Promise<void> {
    await this.accion('vista', async () => this.vista.set(await this.cliente.pedir<VistaPrevia>('POST', '/noticias/vista-previa')));
  }

  async publicar(): Promise<void> {
    const ok = await this.interaccion.confirmar({
      titulo: 'Publicar la edición de noticias',
      mensaje: 'Se escriben en KV los segmentos que cambiaron y /v1/noticias los servirá de inmediato. Solo entran fuentes aprobadas.',
      accion: 'Publicar',
    });
    if (!ok) return;
    await this.accion('publicar', async () => {
      const r = await this.cliente.pedir<{ escrituras: number; omitidosPorPresupuesto: number }>('POST', '/noticias/publicar');
      this.interaccion.avisar('exito', `Edición publicada: ${r.escrituras} segmentos escritos${r.omitidosPorPresupuesto ? `, ${r.omitidosPorPresupuesto} aplazados por presupuesto` : ''}.`);
    });
  }

  private async accion(nombre: 'recopilar' | 'vista' | 'publicar', f: () => Promise<void>): Promise<void> {
    this.ocupado.set(nombre);
    try {
      await f();
    } catch (e) {
      this.interaccion.avisar('error', mensajeDeError(e));
    } finally {
      this.ocupado.set(null);
    }
  }
}
