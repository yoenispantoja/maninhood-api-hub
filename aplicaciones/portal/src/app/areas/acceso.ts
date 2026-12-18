import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

/**
 * Alta cerrada: 06-SEGURIDAD prohíbe autenticación casera. Hasta decidir el
 * mecanismo (invitación de un solo uso o proveedor de identidad gratuito) no
 * se muestra ningún formulario de inicio de sesión.
 */
@Component({
  selector: 'mh-acceso',
  imports: [RouterLink],
  template: `
    <div class="contenedor max-w-2xl py-16">
      <h1 class="text-3xl font-bold">Obtener una clave API</h1>
      <p class="mt-4 leading-relaxed text-mh-text-muted">La beta es privada y por invitación. El registro abierto y el inicio de sesión se activarán cuando el método de acceso seguro esté terminado y revisado.</p>
      <ul class="mt-6 list-disc space-y-2 pl-5 text-mh-text-muted">
        <li>Cada aplicación recibe una clave privada (servidor) y, si la necesita, una pública restringida a sus dominios.</li>
        <li>Plan Comunidad gratuito durante la beta. No hay planes de pago.</li>
      </ul>
      <p class="mt-8"><a routerLink="/documentacion">Mientras tanto, revisa la documentación</a>.</p>
    </div>
  `,
})
export class Acceso {}

@Component({
  selector: 'mh-area-protegida',
  imports: [RouterLink],
  template: `
    <div class="contenedor max-w-2xl py-16">
      <h1 class="text-3xl font-bold">{{ area === 'administracion' ? 'Administración' : 'Mi cuenta' }}</h1>
      <p class="mt-4 leading-relaxed text-mh-text-muted">Esta área requiere inicio de sesión, que aún no está disponible. No se muestra ningún dato hasta que exista una sesión segura.</p>
      <p class="mt-6"><a routerLink="/acceso">Cómo obtener acceso</a></p>
    </div>
  `,
})
export class AreaProtegida {
  protected readonly area = inject(ActivatedRoute).snapshot.data['area'] as string;
}
