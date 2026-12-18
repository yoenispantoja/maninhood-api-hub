import { Injectable, signal } from '@angular/core';

/**
 * Lectura del contrato OpenAPI que se copia al build desde documentacion/.
 * La documentación del portal se construye a partir de él: si cambia una ruta
 * o un parámetro, el portal lo refleja sin duplicar información.
 */

export interface Parametro {
  name: string;
  required: boolean;
  description?: string;
  schema: { type?: string; enum?: string[]; maxLength?: number; example?: string; pattern?: string };
}

export interface Operacion {
  ruta: string;
  slug: string;
  operationId: string;
  summary: string;
  description: string;
  tags: string[];
  estado: 'disponible' | 'datos-de-prueba';
  parameters: Parametro[];
  responses: Record<string, { description: string }>;
}

interface DocumentoOpenApi {
  info: { version: string };
  paths: Record<string, { get: Omit<Operacion, 'ruta' | 'slug' | 'estado'> & { 'x-estado'?: Operacion['estado'] } }>;
}

@Injectable({ providedIn: 'root' })
export class ServicioContrato {
  readonly operaciones = signal<Operacion[]>([]);
  readonly version = signal('');
  readonly error = signal(false);
  private cargado = false;

  cargar(): void {
    if (this.cargado) return;
    this.cargado = true;
    fetch('/openapi.json')
      .then((r) => (r.ok ? (r.json() as Promise<DocumentoOpenApi>) : Promise.reject(new Error(String(r.status)))))
      .then((doc) => {
        this.version.set(doc.info.version);
        this.operaciones.set(
          Object.entries(doc.paths)
            .filter(([ruta]) => ruta.startsWith('/v1/'))
            .map(([ruta, { get }]) => ({ ...get, ruta, slug: ruta.slice(4), estado: get['x-estado'] ?? 'datos-de-prueba' })),
        );
      })
      .catch(() => this.error.set(true));
  }

  operacion(slug: string): Operacion | undefined {
    return this.operaciones().find((o) => o.slug === slug);
  }
}
