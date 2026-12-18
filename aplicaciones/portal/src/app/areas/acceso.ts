import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CabeceraPagina } from '../compartido/cabecera-pagina';
import { Icono } from '../compartido/icono';

/**
 * Alta cerrada: 06-SEGURIDAD prohíbe autenticación casera. Hasta decidir el
 * mecanismo (invitación de un solo uso o proveedor de identidad gratuito) no
 * se muestra ningún formulario de inicio de sesión.
 */
@Component({
  selector: 'mh-acceso',
  imports: [RouterLink, CabeceraPagina, Icono],
  template: `
    <mh-cabecera-pagina sobretitulo="Acceso" titulo="Obtener una clave API">
      La beta es privada y por invitación. El registro abierto y el inicio de sesión se activarán cuando el método de acceso seguro esté terminado y revisado.
    </mh-cabecera-pagina>
    <div class="contenedor py-12">
      <div class="grid gap-5 md:grid-cols-2">
        <div class="tarjeta">
          <mh-icono nombre="llave" [tamano]="26" class="text-mh-primary" />
          <p class="mt-4 leading-relaxed text-mh-text-muted">Cada aplicación recibe una clave privada (servidor) y, si la necesita, una pública restringida a sus dominios.</p>
        </div>
        <div class="tarjeta">
          <mh-icono nombre="escudo" [tamano]="26" class="text-mh-primary" />
          <p class="mt-4 leading-relaxed text-mh-text-muted">Plan Comunidad gratuito durante la beta. No hay planes de pago.</p>
        </div>
      </div>
      <p class="mt-8"><a routerLink="/documentacion">Mientras tanto, revisa la documentación</a>.</p>
    </div>
  `,
})
export class Acceso {}

@Component({
  selector: 'mh-area-protegida',
  imports: [RouterLink, CabeceraPagina],
  template: `
    <mh-cabecera-pagina sobretitulo="Área protegida" [titulo]="area === 'administracion' ? 'Administración' : 'Mi cuenta'">
      Esta área requiere inicio de sesión, que aún no está disponible. No se muestra ningún dato hasta que exista una sesión segura.
    </mh-cabecera-pagina>
    <div class="contenedor py-12">
      <p><a routerLink="/acceso">Cómo obtener acceso</a></p>
    </div>
  `,
})
export class AreaProtegida {
  protected readonly area = inject(ActivatedRoute).snapshot.data['area'] as string;
}
