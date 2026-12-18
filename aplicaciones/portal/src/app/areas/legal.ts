import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * Textos legales PROVISIONALES: describen las reglas técnicas de la beta, no son
 * un documento jurídico revisado. Requieren revisión antes del lanzamiento.
 */
@Component({
  selector: 'mh-terminos',
  template: `
    <article class="contenedor prosa max-w-3xl py-12">
      <h1 class="mb-6 text-3xl font-bold">Términos de uso (borrador)</h1>
      <p><strong>Borrador pendiente de revisión legal.</strong> Resume las condiciones técnicas de la beta.</p>
      <h2>Uso permitido</h2>
      <p>Las claves son personales de cada aplicación. Está prohibido compartir claves privadas, eludir cuotas o usar el servicio para abuso o reventa no autorizada.</p>
      <h2>Datos y fuentes</h2>
      <p>Cada respuesta indica sus fuentes y atribución, que deben conservarse al mostrar los datos. Los datos marcados como de prueba no tienen validez real. Los tipos de cambio son informativos, no cotizaciones operativas.</p>
      <h2>Disponibilidad</h2>
      <p>Servicio beta sin compromiso de disponibilidad (SLA). Las cuotas pueden ajustarse según la capacidad medida.</p>
    </article>
  `,
})
export class Terminos {}

@Component({
  selector: 'mh-privacidad',
  template: `
    <article class="contenedor prosa max-w-3xl py-12">
      <h1 class="mb-6 text-3xl font-bold">Privacidad (borrador)</h1>
      <p><strong>Borrador pendiente de revisión legal.</strong></p>
      <h2>Qué se guarda</h2>
      <p>Del consumo de la API solo se guardan contadores agregados por aplicación y día (retención propuesta: 90 días). No se guardan registros por petición ni direcciones IP en bruto.</p>
      <h2>Claves</h2>
      <p>Las claves se almacenan como huella criptográfica (HMAC), nunca en claro. Se muestran una sola vez al crearlas.</p>
      <h2>Este portal</h2>
      <p>No usa cookies de seguimiento ni analítica de terceros, ni carga fuentes externas. Solo guarda en tu navegador la preferencia de tema claro u oscuro. La consola no guarda la clave que escribes.</p>
    </article>
  `,
})
export class Privacidad {}

@Component({
  selector: 'mh-cambios',
  template: `
    <article class="contenedor prosa max-w-3xl py-12">
      <h1 class="mb-6 text-3xl font-bold">Cambios</h1>
      <h2>0.1.0 · diciembre de 2026 (local, sin publicar)</h2>
      <p>Primeros servicios: hora mundial (cálculo local), efemérides y divisas (con datos de prueba). Claves privadas y públicas, cuotas, ETag y contrato OpenAPI 3.1.</p>
    </article>
  `,
})
export class Cambios {}

@Component({
  selector: 'mh-no-encontrada',
  imports: [RouterLink],
  template: `
    <div class="contenedor py-24 text-center">
      <h1 class="text-3xl font-bold">Página no encontrada</h1>
      <p class="mt-4 text-mh-text-muted"><a routerLink="/">Volver al inicio</a></p>
    </div>
  `,
})
export class NoEncontrada {}
