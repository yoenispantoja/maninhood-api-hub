import { Component, ElementRef, Injectable, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { Icono, type NombreIcono } from '../../compartido/icono';
import type { Ciclo, EstadoFuente, Recomendacion } from './tipos';

export type Tono = 'exito' | 'aviso' | 'error' | 'info' | 'neutro';

const clasesTono: Record<Tono, string> = {
  exito: 'border-mh-success/50 bg-mh-success/10 text-mh-success',
  aviso: 'border-mh-warning/50 bg-mh-warning/10 text-mh-warning',
  error: 'border-mh-error/50 bg-mh-error/10 text-mh-error',
  info: 'border-mh-info/50 bg-mh-info/10 text-mh-info',
  neutro: 'border-mh-border bg-mh-surface-muted text-mh-text-muted',
};

/** Insignia con icono y texto: el estado nunca se comunica solo por color. */
@Component({
  selector: 'mh-chip',
  imports: [Icono],
  template: `<span class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold" [class]="clases()">
    @if (icono(); as i) {
      <mh-icono [nombre]="i" [tamano]="13" [grosor]="2.25" />
    }
    {{ texto() }}
  </span>`,
})
export class Chip {
  readonly texto = input.required<string>();
  readonly tono = input<Tono>('neutro');
  readonly icono = input<NombreIcono | null>(null);
  protected readonly clases = computed(() => clasesTono[this.tono()]);
}

export const chipCiclo: Record<Ciclo, { texto: string; tono: Tono; icono: NombreIcono }> = {
  borrador: { texto: 'Borrador', tono: 'neutro', icono: 'lapiz' },
  en_pruebas: { texto: 'En pruebas', tono: 'info', icono: 'probeta' },
  publicado: { texto: 'Publicado', tono: 'exito', icono: 'correcto' },
  pausado: { texto: 'Pausado', tono: 'aviso', icono: 'pausa' },
};

export const chipFuente: Record<EstadoFuente, { texto: string; tono: Tono; icono: NombreIcono }> = {
  pendiente: { texto: 'Pendiente', tono: 'aviso', icono: 'pendiente' },
  aprobado: { texto: 'Aprobada', tono: 'exito', icono: 'correcto' },
  rechazado: { texto: 'Rechazada', tono: 'error', icono: 'prohibido' },
  pausado: { texto: 'Pausada', tono: 'neutro', icono: 'pausa' },
};

export const chipRecomendacion: Record<Recomendacion, { texto: string; tono: Tono; icono: NombreIcono }> = {
  recomendada: { texto: 'Recomendada', tono: 'exito', icono: 'correcto' },
  con_reservas: { texto: 'Con reservas', tono: 'aviso', icono: 'alerta' },
  no_recomendada: { texto: 'No recomendada', tono: 'error', icono: 'prohibido' },
};

export const tonoResultado = (r: string | null): Tono =>
  r === 'correcta' || r === 'publicada' || r === 'completada' ? 'exito' : r === 'sin_cambios' || r === 'omitida' ? 'neutro' : r === 'bloqueada_robots' ? 'aviso' : 'error';

/** Fecha corta en hora local del operador. */
export function fechaCorta(iso: string | null): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('es', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
}

// --- Avisos (región viva) y confirmaciones ------------------------------------

export interface Aviso {
  tono: 'exito' | 'error';
  texto: string;
}

export interface SolicitudConfirmacion {
  titulo: string;
  mensaje: string;
  accion: string;
  peligro?: boolean;
  /** Pide un motivo opcional (queda en la auditoría). */
  conMotivo?: boolean;
}

@Injectable()
export class InteraccionAdmin {
  readonly aviso = signal<Aviso | null>(null);
  readonly solicitud = signal<SolicitudConfirmacion | null>(null);
  private resolver: ((r: { motivo: string } | null) => void) | null = null;
  private temporizador: ReturnType<typeof setTimeout> | undefined;

  avisar(tono: Aviso['tono'], texto: string): void {
    clearTimeout(this.temporizador);
    this.aviso.set({ tono, texto });
    this.temporizador = setTimeout(() => this.aviso.set(null), tono === 'error' ? 9000 : 5000);
  }

  /** Abre el diálogo y resuelve con el motivo (o null si se cancela). */
  confirmar(s: SolicitudConfirmacion): Promise<{ motivo: string } | null> {
    this.resolver?.(null);
    this.solicitud.set(s);
    return new Promise((r) => (this.resolver = r));
  }

  responder(r: { motivo: string } | null): void {
    this.solicitud.set(null);
    this.resolver?.(r);
    this.resolver = null;
  }
}

/** Diálogo modal nativo (<dialog>): foco atrapado, Esc para cancelar, rol correcto. */
@Component({
  selector: 'mh-dialogo-confirmacion',
  imports: [Icono],
  template: `
    <dialog
      #dialogo
      class="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-mh-lg border border-mh-border bg-mh-surface p-0 text-mh-text shadow-2xl shadow-black/30 backdrop:bg-mh-deep/60 backdrop:backdrop-blur-sm"
      aria-labelledby="dialogo-titulo"
      (cancel)="$event.preventDefault(); interaccion.responder(null)"
    >
      @if (interaccion.solicitud(); as s) {
        <form method="dialog" class="p-6" (submit)="$event.preventDefault(); interaccion.responder({ motivo: motivo.value.trim() })">
          <div class="flex items-start gap-4">
            <span class="inline-flex size-11 shrink-0 items-center justify-center rounded-full" [class]="s.peligro ? 'bg-mh-error/10 text-mh-error' : 'bg-mh-primary/10 text-mh-primary'">
              <mh-icono [nombre]="s.peligro ? 'alerta' : 'marca'" [tamano]="22" />
            </span>
            <div class="min-w-0">
              <h2 id="dialogo-titulo" class="text-lg">{{ s.titulo }}</h2>
              <p class="mt-2 whitespace-pre-line text-sm leading-relaxed text-mh-text-muted">{{ s.mensaje }}</p>
            </div>
          </div>
          <div [hidden]="!s.conMotivo" class="mt-5">
            <label for="dialogo-motivo" class="etiqueta">Motivo (queda en la auditoría)</label>
            <textarea #motivo id="dialogo-motivo" class="campo" rows="2" maxlength="500"></textarea>
          </div>
          <div class="mt-6 flex flex-wrap justify-end gap-3">
            <button type="button" class="boton" (click)="interaccion.responder(null)">Cancelar</button>
            <button type="submit" class="boton-principal" [class.!bg-mh-error]="s.peligro" [class.!border-mh-error]="s.peligro">{{ s.accion }}</button>
          </div>
        </form>
      }
    </dialog>
  `,
})
export class DialogoConfirmacion {
  protected readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  protected readonly interaccion = inject(InteraccionAdmin);

  constructor() {
    effect(() => {
      const d = this.dialogo().nativeElement;
      const abierto = this.interaccion.solicitud() !== null;
      if (abierto && !d.open) d.showModal?.();
      if (!abierto && d.open) d.close();
    });
  }
}
