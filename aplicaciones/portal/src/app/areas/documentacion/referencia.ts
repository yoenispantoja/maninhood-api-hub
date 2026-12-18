import { Component, type ElementRef, type OnDestroy, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CabeceraPagina } from '../../compartido/cabecera-pagina';
import { ServicioTema } from '../../nucleo/tema';

interface ApiScalar {
  createApiReference(elemento: HTMLElement, configuracion: Record<string, unknown>): { destroy(): void };
}

/**
 * Referencia interactiva con Scalar autohospedado (/vendor/scalar). Se desactivan
 * telemetría, proxy externo, IA y persistencia de credenciales; no hace llamadas
 * automáticas. La interfaz de Scalar está en español (locale «es») hasta donde
 * su traducción alcanza: los textos que no traduce se ven en inglés.
 */
@Component({
  selector: 'mh-referencia',
  imports: [RouterLink, CabeceraPagina],
  template: `
    <mh-cabecera-pagina sobretitulo="Desarrolladores" titulo="Referencia OpenAPI" />
    <div class="contenedor py-6 text-sm">
      <a routerLink="/documentacion">Documentación</a> / Referencia OpenAPI ·
      <a href="/openapi.json" download>Descargar openapi.json</a>
      @if (error()) {
        <p role="alert" class="mt-4">No se pudo cargar el visor. El contrato sigue disponible en <a href="/openapi.json">/openapi.json</a>.</p>
      }
    </div>
    <div #visor></div>
  `,
})
export class Referencia implements OnDestroy {
  private readonly visor = viewChild.required<ElementRef<HTMLElement>>('visor');
  private readonly tema = inject(ServicioTema);
  protected readonly error = signal(false);
  private instancia: { destroy(): void } | undefined;

  constructor() {
    afterNextRender(() => void this.montar());
  }

  private async montar(): Promise<void> {
    try {
      const global = window as unknown as { Scalar?: ApiScalar };
      if (!global.Scalar) {
        await new Promise<void>((resolver, rechazar) => {
          const script = document.createElement('script');
          script.src = '/vendor/scalar/standalone.js';
          script.onload = () => resolver();
          script.onerror = () => rechazar(new Error('Scalar'));
          document.head.append(script);
        });
      }
      this.instancia = global.Scalar?.createApiReference(this.visor().nativeElement, {
        url: '/openapi.json',
        locale: 'es',
        telemetry: false,
        persistAuth: false,
        hideClientButton: true,
        // En localhost Scalar muestra herramientas propias y un aviso comercial: se ocultan.
        showDeveloperTools: 'never',
        agent: { disabled: true },
        darkMode: this.tema.tema() === 'oscuro',
        hideDarkModeToggle: true,
        theme: 'none',
        customCss: ':root{--scalar-color-accent:#0B7A70;}',
      });
    } catch {
      this.error.set(true);
    }
  }

  ngOnDestroy(): void {
    this.instancia?.destroy();
  }
}
