import { Component, input, signal } from '@angular/core';

/** Bloque de código con botón de copia accesible. */
@Component({
  selector: 'mh-bloque-codigo',
  host: { class: 'block min-w-0' },
  template: `
    <figure class="overflow-hidden rounded-lg border border-mh-border bg-mh-code-background text-mh-code-text">
      <figcaption class="flex items-center justify-between border-b border-white/10 px-4 py-2 text-xs text-mh-code-muted">
        <span>{{ titulo() }}</span>
        <button type="button" class="rounded px-2 py-1 hover:bg-white/10" (click)="copiar()">
          {{ copiado() ? 'Copiado' : 'Copiar' }}<span class="sr-only"> código {{ titulo() }}</span>
        </button>
      </figcaption>
      <pre class="overflow-x-auto p-4 text-sm leading-relaxed"><code>{{ codigo() }}</code></pre>
    </figure>
    <span class="sr-only" aria-live="polite">{{ copiado() ? 'Código copiado' : '' }}</span>
  `,
})
export class BloqueCodigo {
  readonly titulo = input('');
  readonly codigo = input.required<string>();
  protected readonly copiado = signal(false);

  protected async copiar(): Promise<void> {
    await navigator.clipboard.writeText(this.codigo());
    this.copiado.set(true);
    setTimeout(() => this.copiado.set(false), 2000);
  }
}
