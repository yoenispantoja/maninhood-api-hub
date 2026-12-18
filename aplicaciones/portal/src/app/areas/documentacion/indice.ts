import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BloqueCodigo } from '../../compartido/bloque-codigo';
import { CabeceraPagina } from '../../compartido/cabecera-pagina';
import { EstadoServicio } from '../../compartido/estado-servicio';
import { ServicioContrato } from '../../nucleo/contrato';
import { ENTORNO, URL_API } from '../../nucleo/configuracion';

@Component({
  selector: 'mh-indice-documentacion',
  imports: [RouterLink, BloqueCodigo, EstadoServicio, CabeceraPagina],
  template: `
    <mh-cabecera-pagina sobretitulo="Desarrolladores" titulo="Documentación">Una API REST, una estructura de respuesta y la misma forma de autenticarte en todos los servicios.</mh-cabecera-pagina>
    <div class="contenedor grid gap-10 py-10 lg:grid-cols-[16rem_1fr]">
      <nav aria-label="Documentación" class="lg:sticky lg:top-24 lg:self-start">
        <ul class="space-y-2 rounded-mh-lg border border-mh-border-subtle bg-mh-surface p-5 text-sm">
          <li><a href="/documentacion#introduccion">Introducción</a></li>
          <li><a href="/documentacion#autenticacion">Autenticación</a></li>
          <li><a href="/documentacion#inicio-rapido">Inicio rápido</a></li>
          <li><a href="/documentacion#respuestas">Respuestas</a></li>
          <li><a href="/documentacion#cuotas">Cuotas</a></li>
          <li><a href="/documentacion#errores">Errores</a></li>
          <li class="pt-3 text-xs font-semibold uppercase tracking-wider text-mh-text-muted">Servicios</li>
          @for (o of contrato.operaciones(); track o.slug) {
            <li><a [routerLink]="['/documentacion', o.slug]">{{ o.summary }}</a></li>
          }
          <li class="pt-3"><a routerLink="/documentacion/referencia">Referencia OpenAPI</a></li>
          <li><a href="/openapi.json" download>Descargar openapi.json</a></li>
        </ul>
      </nav>

      <article class="prosa min-w-0 max-w-[75ch]">
        <h2 id="introduccion" class="!mt-0">Introducción</h2>
        <p>Todas las rutas de datos cuelgan de <code>/v1</code>, usan <code>GET</code> y devuelven JSON UTF-8 con la misma estructura: <code>exito</code>, <code>datos</code> y <code>metadatos</code>. Propiedades y parámetros están en español y en camelCase; fechas en ISO 8601 (UTC) y monedas en ISO 4217.</p>
        <p>Contrato versión {{ contrato.version() || '…' }}. {{ esStaging ? 'Entorno de pruebas (staging, sin garantías): los ejemplos apuntan a' : 'Aún no hay un entorno público: los ejemplos apuntan a la API local' }} (<code>{{ urlApi }}</code>).</p>

        <h2 id="autenticacion">Autenticación</h2>
        <p>Envía tu clave en la cabecera <code>X-API-Key</code>, nunca en la URL. Hay dos tipos:</p>
        <ul class="mb-4 list-disc space-y-2 pl-5 text-mh-text-muted">
          <li><strong class="text-mh-text">Privada</strong> (<code>mhhub_live_…</code>): solo en tu servidor. No funciona desde navegador (no recibe CORS).</li>
          <li><strong class="text-mh-text">Pública</strong> (<code>mhhub_pub_…</code>): para widgets y frontend. Solo responde a los orígenes exactos que registres y tiene cuota menor.</li>
        </ul>

        <h2 id="inicio-rapido">Inicio rápido</h2>
        <mh-bloque-codigo titulo="Terminal" [codigo]="inicioRapido" />

        <h2 id="respuestas">Respuestas y caché</h2>
        <p><code>metadatos.fuentes</code>, <code>fechaActualizacion</code> y <code>fechaCaducidad</code> siempre están presentes. Si los datos superan su vigencia pero aún se pueden servir, <code>desactualizado</code> vale <code>true</code> y se añade una advertencia. Usa <code>If-None-Match</code> con el <code>ETag</code> recibido: obtendrás <code>304</code> sin cuerpo si nada cambió (consume la misma cuota).</p>

        <h2 id="cuotas">Cuotas</h2>
        <p>Cada respuesta incluye <code>X-Cuota-Limite</code>, <code>X-Cuota-Restante</code> y <code>X-Cuota-Reinicio</code>. La beta propone 200 unidades diarias por aplicación, 10 peticiones por minuto y 100 unidades para claves públicas; son valores provisionales que se ajustarán al medir. Al superar un límite recibirás <code>429</code> con <code>Retry-After</code>.</p>

        <h2 id="errores">Errores</h2>
        <div class="relative overflow-x-auto">
          <table class="tabla mb-6">
            <thead><tr><th scope="col">HTTP</th><th scope="col">Códigos</th></tr></thead>
            <tbody>
              @for (e of errores; track e[0]) {
                <tr><td>{{ e[0] }}</td><td><code>{{ e[1] }}</code></td></tr>
              }
            </tbody>
          </table>
        </div>
        <mh-bloque-codigo titulo="Ejemplo de error" [codigo]="ejemploError" />

        <h2>Servicios</h2>
        @if (contrato.error()) {
          <p role="alert">No se pudo cargar el contrato. Recarga la página.</p>
        }
        <ul class="divide-y divide-mh-border border-y border-mh-border">
          @for (o of contrato.operaciones(); track o.slug) {
            <li class="flex flex-wrap items-center justify-between gap-3 py-3">
              <a [routerLink]="['/documentacion', o.slug]"><code>GET {{ o.ruta }}</code> · {{ o.summary }}</a>
              <mh-estado-servicio [estado]="o.estado" />
            </li>
          }
        </ul>
      </article>
    </div>
  `,
})
export class IndiceDocumentacion {
  protected readonly contrato = inject(ServicioContrato);
  protected readonly urlApi = URL_API;
  protected readonly esStaging = ENTORNO === 'staging';
  protected readonly inicioRapido = `curl -i '${URL_API}/v1/hora?zonas=America/Havana,Europe/Madrid' \\\n  -H "X-API-Key: \${MH_CLAVE_API}"`;
  protected readonly ejemploError = `{
  "exito": false,
  "error": { "codigo": "CUOTA_AGOTADA", "mensaje": "Has alcanzado el límite de consumo. Inténtalo más tarde." },
  "metadatos": { "servicio": "hora", "version": "1", "idPeticion": "ejemplo" }
}`;
  protected readonly errores = [
    ['400', 'PARAMETRO_NO_VALIDO, CONSULTA_EXCESIVA'],
    ['401', 'CLAVE_NO_VALIDA'],
    ['403', 'SERVICIO_NO_AUTORIZADO, ORIGEN_NO_AUTORIZADO'],
    ['404', 'SERVICIO_NO_ENCONTRADO, RECURSO_NO_ENCONTRADO'],
    ['422', 'ZONA_NO_ADMITIDA, FECHA_NO_ADMITIDA, MONEDA_NO_ADMITIDA'],
    ['429', 'LIMITE_TEMPORAL, CUOTA_AGOTADA, LIMITE_GLOBAL'],
    ['503', 'DATOS_NO_DISPONIBLES, SERVICIO_SUSPENDIDO, CONTROL_NO_DISPONIBLE'],
    ['500', 'ERROR_INTERNO'],
  ];

  constructor() {
    this.contrato.cargar();
  }
}
