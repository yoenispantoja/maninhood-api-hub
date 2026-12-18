import { Injectable, signal } from '@angular/core';

type Tema = 'claro' | 'oscuro';
const CLAVE = 'mh-tema';

/** Tema claro/oscuro: respeta la preferencia del sistema y recuerda la elección local. */
@Injectable({ providedIn: 'root' })
export class ServicioTema {
  readonly tema = signal<Tema>(this.inicial());

  constructor() {
    this.aplicar(this.tema());
  }

  alternar(): void {
    const siguiente: Tema = this.tema() === 'claro' ? 'oscuro' : 'claro';
    this.tema.set(siguiente);
    localStorage.setItem(CLAVE, siguiente);
    this.aplicar(siguiente);
  }

  private inicial(): Tema {
    const guardado = localStorage.getItem(CLAVE);
    if (guardado === 'claro' || guardado === 'oscuro') return guardado;
    return matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
  }

  private aplicar(tema: Tema): void {
    // marca.css conmuta los tokens con data-theme; el valor es el del kit de marca.
    document.documentElement.dataset['theme'] = tema === 'oscuro' ? 'dark' : 'light';
  }
}
