import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CabeceraPagina } from '../compartido/cabecera-pagina';

/**
 * Textos legales PROVISIONALES: describen las reglas técnicas de la beta, no son
 * un documento jurídico revisado. Requieren revisión antes del lanzamiento.
 */
@Component({
  selector: 'mh-terminos',
  imports: [CabeceraPagina],
  template: `
    <mh-cabecera-pagina sobretitulo="Legal" titulo="Términos de uso (borrador)" />
    <div class="contenedor py-12"><article class="prosa max-w-[75ch]">
      <p><strong>Borrador pendiente de revisión legal.</strong> Resume las condiciones técnicas de la beta.</p>
      <h2>Uso permitido</h2>
      <p>Las claves son personales de cada aplicación. Está prohibido compartir claves privadas, eludir cuotas o usar el servicio para abuso o reventa no autorizada.</p>
      <h2>Datos y fuentes</h2>
      <p>Cada respuesta indica sus fuentes y atribución, que deben conservarse al mostrar los datos. Los datos marcados como de prueba no tienen validez real. Los tipos de cambio son informativos, no cotizaciones operativas.</p>
      <h2>Disponibilidad</h2>
      <p>Servicio beta sin compromiso de disponibilidad (SLA). Las cuotas pueden ajustarse según la capacidad medida.</p>
    </article></div>
  `,
})
export class Terminos {}

@Component({
  selector: 'mh-privacidad',
  imports: [CabeceraPagina],
  template: `
    <mh-cabecera-pagina sobretitulo="Legal" titulo="Privacidad (borrador)" />
    <div class="contenedor py-12"><article class="prosa max-w-[75ch]">
      <p><strong>Borrador pendiente de revisión legal.</strong></p>
      <h2>Qué se guarda</h2>
      <p>Del consumo de la API solo se guardan contadores agregados por aplicación y día (retención propuesta: 90 días). No se guardan registros por petición ni direcciones IP en bruto.</p>
      <h2>Claves</h2>
      <p>Las claves se almacenan como huella criptográfica (HMAC), nunca en claro. Se muestran una sola vez al crearlas.</p>
      <h2>Este portal</h2>
      <p>No usa cookies de seguimiento ni analítica de terceros, ni carga fuentes externas. Solo guarda en tu navegador la preferencia de tema claro u oscuro. La consola no guarda la clave que escribes.</p>
    </article></div>
  `,
})
export class Privacidad {}

@Component({
  selector: 'mh-cambios',
  imports: [CabeceraPagina],
  template: `
    <mh-cabecera-pagina sobretitulo="Novedades" titulo="Cambios" />
    <div class="contenedor py-12"><article class="prosa max-w-[75ch]">
      <h2>0.1.0 · diciembre de 2026 (local, sin publicar)</h2>
      <p>Primeros servicios: hora mundial (cálculo local), efemérides (Wikipedia) y divisas (tasas oficiales del Banco Central de Cuba), con datos reales y la fuente indicada en cada respuesta. Claves privadas y públicas, cuotas, ETag y contrato OpenAPI 3.1.</p>
    </article></div>
  `,
})
export class Cambios {}

@Component({
  selector: 'mh-no-encontrada',
  imports: [RouterLink, CabeceraPagina],
  template: `
    <mh-cabecera-pagina sobretitulo="Error 404" titulo="Página no encontrada">La dirección que buscas no existe o se ha movido.</mh-cabecera-pagina>
    <div class="contenedor py-16">
      <p><a routerLink="/">Volver al inicio</a></p>
    </div>
  `,
})
export class NoEncontrada {}
