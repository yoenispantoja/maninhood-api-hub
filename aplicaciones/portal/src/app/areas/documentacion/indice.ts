import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BloqueCodigo } from '../../compartido/bloque-codigo';
import { CabeceraPagina } from '../../compartido/cabecera-pagina';
import { EstadoServicio } from '../../compartido/estado-servicio';
import { ServicioContrato } from '../../nucleo/contrato';
import { ENTORNO, URL_API } from '../../nucleo/configuracion';
import { Aviso } from '../../compartido/aviso';
import { BandaPromo } from '../../compartido/promo';
import { Burbuja } from '../../compartido/burbuja';
import { EspacioAnuncio } from '../../compartido/espacio-anuncio';
import { Icono, iconoDeServicio } from '../../compartido/icono';
import { LateralDocumentacion } from './lateral';
import { MenuDocumentacion } from './menu';

@Component({
  selector: 'mh-indice-documentacion',
  imports: [RouterLink, BloqueCodigo, EstadoServicio, CabeceraPagina, Aviso, BandaPromo, Burbuja, EspacioAnuncio, Icono, LateralDocumentacion, MenuDocumentacion],
  template: `
    <mh-cabecera-pagina sobretitulo="Desarrolladores" titulo="Documentación" icono="libro">Una sola forma de pedir datos y una sola forma de recibirlos. Si aprendes un servicio, ya sabes usarlos todos.</mh-cabecera-pagina>
    <div class="contenedor grid gap-8 py-8 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,1fr)_19rem]">
      <mh-menu-documentacion />

      <article class="prosa min-w-0">
        <h2 id="introduccion" class="titulo-doc !mt-0"><mh-icono nombre="libro" [tamano]="22" />Introducción</h2>
        <p>Pides con <code>GET</code> a una ruta que empieza por <code>/v1</code> y recibes JSON con tres piezas: <code>exito</code>, <code>datos</code> y <code>metadatos</code>. Todo en español y en camelCase; las fechas en ISO 8601 (UTC) y las monedas en ISO 4217.</p>
        <mh-burbuja class="mb-4">Contrato versión {{ contrato.version() || '…' }}. {{ entorno === 'produccion' ? 'Los ejemplos apuntan a la API pública' : entorno === 'staging' ? 'Estás en el entorno de pruebas (sin garantías): los ejemplos apuntan a' : 'Los ejemplos apuntan a la API local' }} <code class="break-all">{{ urlApi }}</code>.</mh-burbuja>

        <h2 id="autenticacion" class="titulo-doc"><mh-icono nombre="llave" [tamano]="22" />Autenticación</h2>
        <p>Envía tu clave en la cabecera <code>X-API-Key</code>. Hay dos tipos, cada una para su sitio:</p>
        <ul class="mb-4 grid gap-4 sm:grid-cols-2">
          <li class="tarjeta !p-5"><span class="mb-2 inline-flex items-center gap-2 font-semibold"><mh-icono nombre="escudo" [tamano]="18" class="text-mh-primary" />Privada</span><p class="!mb-0 text-sm"><code>mhhub_live_…</code> · Solo en tu servidor. No funciona desde el navegador (no recibe CORS).</p></li>
          <li class="tarjeta !p-5"><span class="mb-2 inline-flex items-center gap-2 font-semibold"><mh-icono nombre="globo" [tamano]="18" class="text-mh-primary" />Pública</span><p class="!mb-0 text-sm"><code>mhhub_pub_…</code> · Para widgets y frontend. Solo responde a los orígenes exactos que registres y tiene menos cuota.</p></li>
        </ul>
        <mh-aviso tipo="aviso" titulo="Nunca pongas la clave en la URL">Las URL quedan en historiales y registros. Si una clave privada se filtra, pide que la revoquen.</mh-aviso>

        <h2 id="inicio-rapido" class="titulo-doc"><mh-icono nombre="cohete" [tamano]="22" />Inicio rápido</h2>
        <p>Guarda tu clave en la variable <code>MH_CLAVE_API</code> y pide la hora de dos ciudades:</p>
        <mh-bloque-codigo titulo="Terminal" [codigo]="inicioRapido" />
        <mh-aviso tipo="consejo" titulo="¿Prefieres no usar la terminal?">La <a routerLink="/consola">consola del portal</a> lanza las mismas peticiones desde el navegador.</mh-aviso>

        <h2 id="respuestas" class="titulo-doc"><mh-icono nombre="llaves" [tamano]="22" />Respuestas y caché</h2>
        <p>Cada respuesta dice de dónde salen los datos (<code>metadatos.fuentes</code>), cuándo se actualizaron (<code>fechaActualizacion</code>) y hasta cuándo valen (<code>fechaCaducidad</code>). Si ya pasó su vigencia pero todavía se pueden servir, <code>desactualizado</code> vale <code>true</code> y llega una advertencia.</p>
        <mh-aviso tipo="consejo" titulo="Ahorra ancho de banda con ETag">Envía <code>If-None-Match</code> con el <code>ETag</code> recibido: si nada cambió obtienes <code>304</code> sin cuerpo (consume la misma cuota).</mh-aviso>

        <h2 id="cuotas" class="titulo-doc"><mh-icono nombre="medidor" [tamano]="22" />Cuotas</h2>
        <p>Las cabeceras <code>X-Cuota-Limite</code>, <code>X-Cuota-Restante</code> y <code>X-Cuota-Reinicio</code> te dicen cuánto te queda. La beta propone estos límites, provisionales hasta medir el consumo real:</p>
        <ul class="mb-4 grid gap-3 sm:grid-cols-3">
          @for (c of cuotas; track c[1]) {
            <li class="rounded-mh-md border border-mh-border-subtle bg-mh-surface-muted p-4 text-center"><span class="block font-[family-name:var(--mh-font-display)] text-3xl font-extrabold text-mh-link">{{ c[0] }}</span><span class="text-xs text-mh-text-muted">{{ c[1] }}</span></li>
          }
        </ul>
        <p>Al superar un límite recibes <code>429</code> con la cabecera <code>Retry-After</code>.</p>

        <h2 id="errores" class="titulo-doc"><mh-icono nombre="advertencia" [tamano]="22" />Errores</h2>
        <p>Los errores usan la misma estructura, con un <code>codigo</code> estable para tu programa y un <code>mensaje</code> para personas.</p>
        <div class="relative overflow-x-auto">
          <table class="tabla mb-6">
            <thead><tr><th scope="col">HTTP</th><th scope="col">Códigos</th></tr></thead>
            <tbody>
              @for (e of errores; track e[0]) {
                <tr><td>{{ e[0] }}</td><td><code class="break-all">{{ e[1] }}</code></td></tr>
              }
            </tbody>
          </table>
        </div>
        <mh-bloque-codigo titulo="Ejemplo de error" [codigo]="ejemploError" />

        <h2 class="titulo-doc"><mh-icono nombre="modulos" [tamano]="22" />Servicios</h2>
        @if (contrato.error()) {
          <p role="alert">No se pudo cargar el contrato. Recarga la página.</p>
        }
        <ul class="grid gap-3 sm:grid-cols-2">
          @for (o of contrato.operaciones(); track o.slug) {
            <li class="tarjeta flex items-start gap-3 !p-4">
              <span class="grid size-10 shrink-0 place-items-center rounded-mh-md bg-mh-surface-raised text-mh-primary"><mh-icono [nombre]="iconoDe(o.slug)" [tamano]="20" /></span>
              <div class="min-w-0">
                <a class="font-semibold after:absolute after:inset-0 after:content-['']" [routerLink]="['/documentacion', o.slug]">{{ o.summary }}</a>
                <p class="!mb-2 break-all font-mono text-xs">GET {{ o.ruta }}</p>
                <mh-estado-servicio [estado]="o.estado" />
              </div>
            </li>
          }
        </ul>

        <mh-promo class="mt-10" tipo="clave" />
        <mh-espacio-anuncio class="mt-8" hueco="docs-inferior" />
      </article>

      <mh-lateral-documentacion />
    </div>
  `,
})
export class IndiceDocumentacion {
  protected readonly contrato = inject(ServicioContrato);
  protected readonly urlApi = URL_API;
  protected readonly entorno = ENTORNO;
  protected readonly inicioRapido = `curl -i '${URL_API}/v1/hora?zonas=America/Havana,Europe/Madrid' \\\n  -H "X-API-Key: \${MH_CLAVE_API}"`;
  protected readonly ejemploError = `{
  "exito": false,
  "error": { "codigo": "CUOTA_AGOTADA", "mensaje": "Has alcanzado el límite de consumo. Inténtalo más tarde." },
  "metadatos": { "servicio": "hora", "version": "1", "idPeticion": "ejemplo" }
}`;
  protected readonly cuotas = [['200', 'unidades al día por aplicación'], ['10', 'peticiones por minuto'], ['100', 'unidades al día con clave pública']];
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

  protected iconoDe(slug: string) {
    return iconoDeServicio[slug.split('/')[0] ?? slug] ?? 'modulos';
  }

  constructor() {
    this.contrato.cargar();
  }
}
