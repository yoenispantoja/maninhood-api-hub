import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Burbuja } from '../../compartido/burbuja';
import { EspacioAnuncio } from '../../compartido/espacio-anuncio';
import { Icono } from '../../compartido/icono';

/** Columna derecha de la documentación: atajo, consejo y hueco publicitario. */
@Component({
  selector: 'mh-lateral-documentacion',
  imports: [RouterLink, Burbuja, EspacioAnuncio, Icono],
  host: { class: 'block min-w-0 lg:col-start-2 xl:col-start-3 xl:row-start-1' },
  template: `
    <div class="grid gap-5 sm:grid-cols-2 xl:sticky xl:top-20 xl:grid-cols-1">
      <div class="superficie-profunda rounded-mh-lg bg-mh-deep p-6 text-white">
        <h2 class="text-lg font-bold !text-white"><span aria-hidden="true">🧩 </span>¿Sin ganas de programar?</h2>
        <p class="mt-2 text-sm text-mh-deep-muted">Pega un widget en 1 minuto: una etiqueta y tu web muestra los datos.</p>
        <a routerLink="/widgets" class="boton-menta mt-4 !px-4 !py-2">Ver widgets <mh-icono nombre="diagonal" [tamano]="16" /></a>
      </div>
      <mh-burbuja icono="llave">¿Aún no tienes clave? <a routerLink="/acceso">Pide la tuya</a> y prueba las rutas en la <a routerLink="/consola">consola</a>.</mh-burbuja>
      <mh-espacio-anuncio hueco="docs-lateral" formato="rectangulo" />
    </div>
  `,
})
export class LateralDocumentacion {}
