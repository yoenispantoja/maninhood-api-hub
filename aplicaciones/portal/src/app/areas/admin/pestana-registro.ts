import { Component, inject, signal } from '@angular/core';
import { Icono } from '../../compartido/icono';
import { ClienteAdmin, mensajeDeError } from './cliente-admin';
import type { EjecucionServicio, EventoAuditoria, Incidencia, Lectura } from './tipos';
import { Chip, InteraccionAdmin, fechaCorta, tonoResultado } from './ui';

type Vista = 'lecturas' | 'ciclos' | 'incidencias' | 'auditoria';

/** Registro de operación: lecturas por fuente, ciclos, incidencias y auditoría. */
@Component({
  selector: 'mh-pestana-registro',
  imports: [Chip, Icono],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 class="text-xl">Registro</h2>
        <p class="mt-1 max-w-3xl text-sm text-mh-text-muted">Qué hizo el motor y quién cambió qué. Los errores se guardan saneados (sin URLs ni trazas).</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <div role="group" aria-label="Qué registro ver" class="flex flex-wrap gap-2">
          @for (v of vistas; track v.valor) {
            <button type="button" class="rounded-full border px-3 py-1.5 text-sm" [class]="vista() === v.valor ? 'border-mh-primary bg-mh-primary text-mh-primary-foreground' : 'border-mh-border hover:border-mh-primary'" [attr.aria-pressed]="vista() === v.valor" (click)="vista.set(v.valor)">{{ v.texto }}</button>
          }
        </div>
        <button type="button" class="boton !py-1.5" (click)="cargar()"><mh-icono nombre="recargar" [tamano]="16" /> Actualizar</button>
      </div>
    </div>

    <div class="mt-6 overflow-x-auto rounded-mh-lg border border-mh-border-subtle bg-mh-surface px-5 py-2">
      @switch (vista()) {
        @case ('lecturas') {
          <table class="tabla min-w-[900px]">
            <caption class="sr-only">Lecturas de fuentes</caption>
            <thead><tr><th scope="col">Inicio</th><th scope="col">Fuente</th><th scope="col">Modo</th><th scope="col">Resultado</th><th scope="col">Leídos</th><th scope="col">Aceptados</th><th scope="col">Rechazados</th><th scope="col">Llamadas</th><th scope="col">Error</th></tr></thead>
            <tbody>
              @for (x of lecturas(); track x.id) {
                <tr>
                  <td class="whitespace-nowrap">{{ fecha(x.inicio) }}</td><td class="font-mono text-xs">{{ x.fuente_id }}</td><td>{{ x.modo }}</td>
                  <td><mh-chip [texto]="x.resultado.replace('_', ' ')" [tono]="tonoResultado(x.resultado)" /></td>
                  <td class="tabular-nums">{{ x.leidos }}</td><td class="tabular-nums">{{ x.aceptados }}</td><td class="tabular-nums">{{ x.rechazados }}</td><td class="tabular-nums">{{ x.llamadas }}</td>
                  <td class="text-xs text-mh-error">{{ x.error_sanitizado ?? '' }}</td>
                </tr>
              } @empty { <tr><td colspan="9" class="py-8 text-center text-mh-text-muted">Sin lecturas.</td></tr> }
            </tbody>
          </table>
        }
        @case ('ciclos') {
          <table class="tabla min-w-[760px]">
            <caption class="sr-only">Ciclos de recolección</caption>
            <thead><tr><th scope="col">Inicio</th><th scope="col">Servicio</th><th scope="col">Resultado</th><th scope="col">Llamadas</th><th scope="col">Escrituras KV</th><th scope="col">Error</th></tr></thead>
            <tbody>
              @for (x of ciclos(); track x.id) {
                <tr>
                  <td class="whitespace-nowrap">{{ fecha(x.inicio) }}</td><td>{{ x.servicio_id }}</td>
                  <td><mh-chip [texto]="x.resultado ?? 'en curso'" [tono]="x.resultado ? tonoResultado(x.resultado) : 'info'" /></td>
                  <td class="tabular-nums">{{ x.llamadas }}</td><td class="tabular-nums">{{ x.escritura }}</td><td class="text-xs text-mh-error">{{ x.error_sanitizado ?? '' }}</td>
                </tr>
              } @empty { <tr><td colspan="6" class="py-8 text-center text-mh-text-muted">Sin ciclos.</td></tr> }
            </tbody>
          </table>
        }
        @case ('incidencias') {
          <table class="tabla min-w-[760px]">
            <caption class="sr-only">Incidencias</caption>
            <thead><tr><th scope="col">Fecha</th><th scope="col">Servicio</th><th scope="col">Severidad</th><th scope="col">Estado</th><th scope="col">Descripción</th></tr></thead>
            <tbody>
              @for (x of incidencias(); track x.id) {
                <tr>
                  <td class="whitespace-nowrap">{{ fecha(x.fecha) }}</td><td>{{ x.servicio_id ?? '—' }}</td>
                  <td><mh-chip [texto]="x.severidad" [tono]="x.severidad === 'alta' ? 'error' : 'aviso'" icono="alerta" /></td>
                  <td>{{ x.estado }}</td><td class="text-sm">{{ x.descripcion }}</td>
                </tr>
              } @empty { <tr><td colspan="5" class="py-8 text-center text-mh-text-muted">Sin incidencias.</td></tr> }
            </tbody>
          </table>
        }
        @case ('auditoria') {
          <table class="tabla min-w-[760px]">
            <caption class="sr-only">Auditoría de la administración</caption>
            <thead><tr><th scope="col">Fecha</th><th scope="col">Actor</th><th scope="col">Acción</th><th scope="col">Objeto</th><th scope="col">Detalles</th></tr></thead>
            <tbody>
              @for (x of auditoria(); track x.id) {
                <tr>
                  <td class="whitespace-nowrap">{{ fecha(x.fecha) }}</td><td class="font-mono text-xs">{{ x.actor_id ?? '—' }}</td>
                  <td><code class="text-xs">{{ x.tipo }}</code></td><td class="font-mono text-xs">{{ x.objeto_id ?? '—' }}</td>
                  <td class="max-w-md text-xs break-words text-mh-text-muted">{{ detalles(x) }}</td>
                </tr>
              } @empty { <tr><td colspan="5" class="py-8 text-center text-mh-text-muted">Sin eventos.</td></tr> }
            </tbody>
          </table>
        }
      }
    </div>
  `,
})
export class PestanaRegistro {
  private readonly cliente = inject(ClienteAdmin);
  private readonly interaccion = inject(InteraccionAdmin);
  protected readonly vista = signal<Vista>('lecturas');
  protected readonly lecturas = signal<Lectura[]>([]);
  protected readonly ciclos = signal<EjecucionServicio[]>([]);
  protected readonly incidencias = signal<Incidencia[]>([]);
  protected readonly auditoria = signal<EventoAuditoria[]>([]);
  protected readonly fecha = fechaCorta;
  protected readonly tonoResultado = tonoResultado;
  protected readonly vistas: { valor: Vista; texto: string }[] = [
    { valor: 'lecturas', texto: 'Lecturas' },
    { valor: 'ciclos', texto: 'Ciclos' },
    { valor: 'incidencias', texto: 'Incidencias' },
    { valor: 'auditoria', texto: 'Auditoría' },
  ];

  constructor() {
    void this.cargar();
  }

  detalles(e: EventoAuditoria): string {
    return e.detalles_sanitizados ? Object.entries(e.detalles_sanitizados).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join(' · ') : '';
  }

  async cargar(): Promise<void> {
    try {
      const [ejecuciones, incidencias, auditoria] = await Promise.all([
        this.cliente.pedir<{ lecturas: Lectura[]; ciclos: EjecucionServicio[] }>('GET', '/ejecuciones?limite=100'),
        this.cliente.pedir<Incidencia[]>('GET', '/incidencias?limite=100'),
        this.cliente.pedir<EventoAuditoria[]>('GET', '/auditoria?limite=100'),
      ]);
      this.lecturas.set(ejecuciones.lecturas);
      this.ciclos.set(ejecuciones.ciclos);
      this.incidencias.set(incidencias);
      this.auditoria.set(auditoria);
    } catch (e) {
      this.interaccion.avisar('error', mensajeDeError(e));
    }
  }
}
