import { Component, computed, inject, input, signal } from '@angular/core';
import { Icono } from '../../compartido/icono';
import { ClienteAdmin, mensajeDeError } from './cliente-admin';
import { categoriasNoticias, type EstadoFuente, type Fuente, type Lectura, type ResultadoPrueba, type ResumenPublicacion } from './tipos';
import { Chip, InteraccionAdmin, chipFuente, chipRecomendacion, fechaCorta, tonoResultado, type Tono } from './ui';

type DatosFuente = Omit<Fuente, 'id' | 'estado' | 'esEjemplo' | 'recomendacion' | 'terminosVerificadosEn' | 'robots' | 'robotsComprobadoEn' | 'ultimaLecturaEn' | 'actualizadoEn'>;

const fuenteVacia = (): DatosFuente => ({
  nombre: '',
  editor: '',
  urlFeed: 'https://',
  urlSitio: 'https://',
  urlTerminos: null,
  formato: 'auto',
  idioma: 'es',
  categorias: [],
  etiquetas: [],
  usoPermitido: 'titular_enlace',
  permiteImagen: false,
  frecuenciaMinutos: 60,
  notasTerminos: '',
});

const textoRobots: Record<Fuente['robots'], { texto: string; tono: Tono }> = {
  sin_comprobar: { texto: 'robots sin comprobar', tono: 'neutro' },
  permitido: { texto: 'robots permite', tono: 'exito' },
  bloqueado: { texto: 'robots bloquea', tono: 'error' },
  error: { texto: 'robots ilegible', tono: 'aviso' },
};

const accionesEstado: Record<EstadoFuente, { texto: string; peligro: boolean; mensaje: string }> = {
  aprobado: { texto: 'Aprobar', peligro: false, mensaje: 'Sus titulares entrarán en la próxima recopilación y podrán publicarse, siempre con enlace y crédito a la fuente.' },
  rechazado: { texto: 'Rechazar', peligro: true, mensaje: 'La fuente no se leerá ni se publicará. Sus noticias ya recopiladas dejan de entrar en las ediciones.' },
  pausado: { texto: 'Pausar', peligro: true, mensaje: 'Se deja de leer la fuente y sus noticias salen de la próxima edición.' },
  pendiente: { texto: 'Devolver a pendiente', peligro: false, mensaje: 'La fuente queda en revisión: no se lee ni se publica.' },
};

/** Lleva a la vista el resultado recién pintado (queda bajo la tabla). */
const mostrar = (id: string) => setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }));

/** Registro de fuentes: revisión de términos, aprobación, prueba en seco y lecturas. */
@Component({
  selector: 'mh-pestana-fuentes',
  imports: [Chip, Icono],
  template: `
    <section class="rounded-mh-lg border border-mh-border-subtle bg-mh-surface p-5" aria-labelledby="titulo-como">
      <h2 id="titulo-como" class="text-xl">¿Cómo funciona?</h2>
      <ol class="mt-4 grid gap-4 md:grid-cols-3">
        <li class="flex gap-3"><span class="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-mh-primary text-sm font-bold text-mh-primary-foreground" aria-hidden="true">1</span><p class="text-sm leading-relaxed"><strong>Aprueba fuentes.</strong> Son los medios de los que mostraremos titulares. Hasta que apruebes una, no se lee.</p></li>
        <li class="flex gap-3"><span class="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-mh-primary text-sm font-bold text-mh-primary-foreground" aria-hidden="true">2</span><p class="text-sm leading-relaxed"><strong>El motor recoge titulares cada hora.</strong> Lee solo los feeds públicos de las fuentes aprobadas y clasifica cada noticia.</p></li>
        <li class="flex gap-3"><span class="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-mh-primary text-sm font-bold text-mh-primary-foreground" aria-hidden="true">3</span><p class="text-sm leading-relaxed"><strong>Publica.</strong> Con un clic se leen las fuentes y se publica la edición que verán las apps y los widgets.</p></li>
      </ol>
      <p class="mt-4 rounded-mh-md bg-mh-surface-muted px-4 py-3 text-sm leading-relaxed text-mh-text-muted"><strong class="text-mh-text">¿Por qué importan los términos?</strong> Cada medio dice en su página legal qué se puede hacer con sus contenidos. Ya los revisamos por ti y marcamos cada fuente como recomendada, con reservas o no recomendada. Es una guía prudente, no un permiso legal: la decisión final es tuya.</p>
    </section>

    <section class="mt-6 grid gap-4 lg:grid-cols-2" aria-label="Acciones principales">
      <div class="rounded-mh-lg border border-mh-primary/40 bg-mh-surface p-5">
        <h2 class="text-lg">Fuentes recomendadas</h2>
        @if (recomendadas().length || conReservas().length) {
          <p class="mt-1 text-sm text-mh-text-muted">Pendientes de aprobar. Solo titular, extracto breve y enlace con crédito.</p>
          @if (recomendadas().length) {
            <ul class="mt-3 flex flex-wrap gap-2">
              @for (f of recomendadas(); track f.id) { <li><mh-chip [texto]="f.nombre" tono="exito" icono="correcto" /></li> }
            </ul>
            <button type="button" class="boton-principal mt-4" (click)="aprobarRecomendadas(false)" [disabled]="aprobando()"><mh-icono nombre="marca" [tamano]="16" /> Aprobar {{ recomendadas().length === 1 ? 'la recomendada' : 'las ' + recomendadas().length + ' recomendadas' }}</button>
          } @else {
            <p class="mt-3 text-sm">Ninguna fuente «recomendada» está pendiente.</p>
          }
          @if (conReservas().length) {
            <div class="mt-4 border-t border-mh-border-subtle pt-4">
              <p class="text-sm text-mh-text-muted">Con reservas ({{ conReservas().length }}): sus términos son restrictivos o ambiguos, aunque enlazar titulares es lo más defendible. Revisa cada resumen abajo o apruébalas todas de una vez.</p>
              <button type="button" class="boton mt-3" (click)="aprobarRecomendadas(true)" [disabled]="aprobando()">Aprobar también las {{ conReservas().length }} con reservas</button>
            </div>
          }
        } @else {
          <p class="mt-2 text-sm text-mh-text-muted">No hay fuentes recomendadas pendientes. Las que quedan por decidir están en la tabla.</p>
        }
        <p class="mt-4 text-xs text-mh-text-muted">Las «no recomendadas» nunca se aprueban en bloque.</p>
      </div>
      <div class="rounded-mh-lg border border-mh-border-subtle bg-mh-surface p-5">
        <h2 class="text-lg">Publicar noticias ahora</h2>
        <p class="mt-1 text-sm text-mh-text-muted">Lee las fuentes aprobadas, prepara la edición y la publica en un solo paso. Hay {{ aprobadas() }} {{ aprobadas() === 1 ? 'fuente aprobada' : 'fuentes aprobadas' }}.</p>
        <button type="button" class="boton-principal mt-4" (click)="publicarAhora()" [disabled]="publicando() || aprobadas() === 0"><mh-icono nombre="enviar" [tamano]="16" /> {{ publicando() ? 'Publicando…' : 'Publicar noticias ahora' }}</button>
        @if (aprobadas() === 0) { <p class="mt-2 text-xs text-mh-warning">Aprueba al menos una fuente primero.</p> }
        <div aria-live="polite">
          @if (resumenPublicacion(); as r) {
            <p class="mt-4 rounded-mh-md bg-mh-surface-muted px-4 py-3 text-sm leading-relaxed">
              <strong>Hecho.</strong> Se leyeron {{ r.recopilacion?.fuentes?.length ?? 0 }} fuentes; hay {{ r.vistaPrevia?.totales?.publicadas ?? 0 }} noticias publicables
              ({{ r.vistaPrevia?.totales?.duplicadas ?? 0 }} duplicadas y {{ r.vistaPrevia?.totales?.excluidas ?? 0 }} excluidas aparte) y se actualizaron {{ r.publicacion?.escrituras ?? 0 }} secciones.
            </p>
          }
        </div>
      </div>
    </section>

    <div class="mt-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 class="text-xl">Todas las fuentes</h2>
        <p class="mt-1 max-w-3xl text-sm text-mh-text-muted">Solo feeds públicos (RSS, Atom o JSON Feed). Estados: <strong>pendiente</strong> (aún no se lee), <strong>aprobada</strong> (se lee y se publica), <strong>pausada</strong> (se deja de leer, se puede reactivar) y <strong>rechazada</strong> (descartada).</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="boton" (click)="cargar()" [disabled]="cargando()"><mh-icono nombre="recargar" [tamano]="16" /> Actualizar</button>
        <button type="button" class="boton" (click)="nueva()"><mh-icono nombre="mas" [tamano]="16" /> Añadir otra fuente</button>
      </div>
    </div>

    <div class="mt-4 flex flex-wrap items-end gap-4">
      <div class="min-w-60 flex-1">
        <label for="buscar-fuente" class="etiqueta">Buscar</label>
        <input id="buscar-fuente" type="search" class="campo" placeholder="Nombre, editor o id" (input)="texto.set($any($event.target).value)" />
      </div>
      <div role="group" aria-label="Filtrar por estado" class="flex flex-wrap gap-2">
        @for (e of filtrosEstado; track e.valor) {
          <button type="button" class="rounded-full border px-3 py-1.5 text-sm transition-colors" [class]="filtro() === e.valor ? 'border-mh-primary bg-mh-primary text-mh-primary-foreground' : 'border-mh-border hover:border-mh-primary'" [attr.aria-pressed]="filtro() === e.valor" (click)="filtro.set(e.valor)">
            {{ e.texto }} <span class="tabular-nums opacity-75">{{ cuenta(e.valor) }}</span>
          </button>
        }
      </div>
    </div>

    @if (formulario(); as fm) {
      <form class="mt-6 grid gap-4 rounded-mh-lg border border-mh-primary/40 bg-mh-surface p-5 md:grid-cols-2 xl:grid-cols-4" (submit)="$event.preventDefault(); guardar()" aria-labelledby="titulo-form-fuente">
        <h3 id="titulo-form-fuente" class="text-base md:col-span-2 xl:col-span-4">{{ fm.id ? 'Editar «' + fm.datos.nombre + '»' : 'Nueva fuente (quedará pendiente)' }}</h3>
        @if (!fm.id) {
          <div>
            <label class="etiqueta" for="f-id">Id (minúsculas y guiones)</label>
            <input class="campo font-mono" id="f-id" required pattern="[a-z][a-z0-9-]{1,39}" (input)="idNueva.set($any($event.target).value)" />
          </div>
        }
        <div><label class="etiqueta" for="f-nombre">Nombre</label><input class="campo" id="f-nombre" required [value]="fm.datos.nombre" (input)="campo('nombre', $any($event.target).value)" /></div>
        <div><label class="etiqueta" for="f-editor">Editor</label><input class="campo" id="f-editor" required [value]="fm.datos.editor" (input)="campo('editor', $any($event.target).value)" /></div>
        <div class="md:col-span-2"><label class="etiqueta" for="f-feed">URL del feed (https, URL final sin redirecciones)</label><input class="campo font-mono" id="f-feed" type="url" required [value]="fm.datos.urlFeed" (input)="campo('urlFeed', $any($event.target).value)" /></div>
        <div class="md:col-span-2"><label class="etiqueta" for="f-sitio">Sitio</label><input class="campo font-mono" id="f-sitio" type="url" required [value]="fm.datos.urlSitio" (input)="campo('urlSitio', $any($event.target).value)" /></div>
        <div class="md:col-span-2">
          <label class="etiqueta" for="f-terminos">Página de términos del medio</label>
          <input class="campo font-mono" id="f-terminos" type="url" aria-describedby="ayuda-terminos" placeholder="https://medio.example/aviso-legal" [value]="fm.datos.urlTerminos ?? ''" (input)="campo('urlTerminos', $any($event.target).value || null)" />
          <p id="ayuda-terminos" class="mt-1 text-xs text-mh-text-muted">Suele estar al pie de su portada: «Aviso legal», «Términos de uso» o «Condiciones». Cópiala tal cual.</p>
        </div>
        <div>
          <label class="etiqueta" for="f-uso">Uso permitido</label>
          <select class="campo" id="f-uso" (change)="campo('usoPermitido', $any($event.target).value)">
            <option value="titular_enlace" [selected]="fm.datos.usoPermitido === 'titular_enlace'">Titular y enlace</option>
            <option value="titular_enlace_resumen" [selected]="fm.datos.usoPermitido === 'titular_enlace_resumen'">Titular, enlace y extracto</option>
          </select>
        </div>
        <div>
          <label class="etiqueta" for="f-formato">Formato</label>
          <select class="campo" id="f-formato" (change)="campo('formato', $any($event.target).value)">
            @for (fo of formatos; track fo) {
              <option [value]="fo" [selected]="fm.datos.formato === fo">{{ fo }}</option>
            }
          </select>
        </div>
        <div><label class="etiqueta" for="f-idioma">Idioma (ISO 639-1)</label><input class="campo" id="f-idioma" required pattern="[a-z]{2}" [value]="fm.datos.idioma" (input)="campo('idioma', $any($event.target).value)" /></div>
        <div><label class="etiqueta" for="f-frecuencia">Leer cada (min)</label><input class="campo" id="f-frecuencia" type="number" min="30" max="1440" [value]="fm.datos.frecuenciaMinutos" (input)="campo('frecuenciaMinutos', +$any($event.target).value)" /></div>
        <fieldset class="md:col-span-2 xl:col-span-3">
          <legend class="etiqueta">Pistas de categoría (máx. 4)</legend>
          <div class="flex flex-wrap gap-x-4 gap-y-2">
            @for (c of categorias; track c) {
              <label class="flex items-center gap-1.5 text-sm"><input type="checkbox" [checked]="fm.datos.categorias.includes(c)" (change)="alternarCategoria(c, $any($event.target).checked)" /> {{ c }}</label>
            }
          </div>
        </fieldset>
        <label class="flex items-center gap-2 self-end text-sm"><input type="checkbox" [checked]="fm.datos.permiteImagen" (change)="campo('permiteImagen', $any($event.target).checked)" /> Los términos permiten la imagen del feed</label>
        <div class="md:col-span-2 xl:col-span-4">
          <label class="etiqueta" for="f-notas">Qué dicen sobre reutilizar sus contenidos (mínimo 20 caracteres)</label>
          <textarea class="campo" id="f-notas" rows="3" maxlength="2000" aria-describedby="ayuda-notas" placeholder="Ej.: Permite citar titulares con enlace y crédito; prohíbe copiar artículos completos." (input)="campo('notasTerminos', $any($event.target).value)">{{ fm.datos.notasTerminos }}</textarea>
          <p id="ayuda-notas" class="mt-1 text-xs text-mh-text-muted">Con una frase basta. Si no encuentras términos, escribe «No publica términos» y ten en cuenta que eso no equivale a un permiso.</p>
        </div>
        <div class="flex flex-wrap justify-end gap-2 md:col-span-2 xl:col-span-4">
          <button type="button" class="boton" (click)="formulario.set(null)">Cancelar</button>
          <button type="submit" class="boton-principal">{{ fm.id ? 'Guardar cambios' : 'Registrar pendiente' }}</button>
        </div>
      </form>
    }

    <div class="mt-4 overflow-x-auto rounded-mh-lg border border-mh-border-subtle bg-mh-surface px-5 py-2">
      <table class="tabla min-w-[900px]">
        <caption class="sr-only">Fuentes registradas</caption>
        <thead>
          <tr><th scope="col">Fuente</th><th scope="col">Estado</th><th scope="col">Qué dicen sus términos</th><th scope="col">Acciones</th></tr>
        </thead>
        <tbody>
          @for (f of filtradas(); track f.id) {
            <tr [class.bg-mh-surface-muted]="seleccion() === f.id">
              <td class="py-3">
                <div class="font-medium">{{ f.nombre }} @if (f.esEjemplo) { <mh-chip texto="ejemplo" tono="info" icono="probeta" /> }</div>
                <div class="mt-0.5 text-xs text-mh-text-muted">{{ f.editor }} · <code>{{ f.id }}</code></div>
                <a class="mt-0.5 block max-w-sm truncate font-mono text-xs" [href]="f.urlFeed" target="_blank" rel="noopener noreferrer nofollow">{{ f.urlFeed }}</a>
              </td>
              <td>
                <div class="flex flex-col items-start gap-1">
                  <mh-chip [texto]="chipFuente[f.estado].texto" [tono]="chipFuente[f.estado].tono" [icono]="chipFuente[f.estado].icono" />
                  @if (avanzado()) { <mh-chip [texto]="textoRobots[f.robots].texto" [tono]="textoRobots[f.robots].tono" icono="radar" /> }
                </div>
              </td>
              <td class="max-w-md text-xs leading-relaxed">
                @if (f.recomendacion) {
                  <mh-chip [texto]="chipRecomendacion[f.recomendacion].texto" [tono]="chipRecomendacion[f.recomendacion].tono" [icono]="chipRecomendacion[f.recomendacion].icono" />
                }
                <p class="mt-1.5">{{ f.notasTerminos || 'Sin revisar todavía.' }}</p>
                <p class="mt-1 text-mh-text-muted">
                  @if (f.urlTerminos) { <a [href]="f.urlTerminos" target="_blank" rel="noopener noreferrer nofollow">Ver sus términos</a> } @else { <span class="text-mh-warning">Sin página de términos registrada</span> }
                  @if (f.terminosVerificadosEn) { · revisado el {{ f.terminosVerificadosEn }} }
                </p>
              </td>
              <td>
                <div class="flex flex-wrap gap-1.5">
                  @if (f.estado !== 'aprobado' && f.estado !== 'rechazado') {
                    <button type="button" class="boton !px-3 !py-1 text-xs !border-mh-success !text-mh-success" (click)="aprobar(f)" [disabled]="ocupado() === f.id"><mh-icono nombre="marca" [tamano]="14" /> Aprobar</button>
                  }
                  <button type="button" class="boton !px-3 !py-1 text-xs" title="Mira qué titulares traería el feed ahora mismo, sin guardar ni publicar nada." (click)="probar(f)" [disabled]="ocupado() === f.id"><mh-icono nombre="probeta" [tamano]="14" /> Probar</button>
                  @if (f.estado === 'aprobado') {
                    <button type="button" class="boton !px-3 !py-1 text-xs" (click)="cambiarEstado(f, 'pausado')" [disabled]="ocupado() === f.id">Pausar</button>
                  }
                  @if (f.estado !== 'rechazado' && f.estado !== 'aprobado') {
                    <button type="button" class="boton !px-3 !py-1 text-xs" (click)="cambiarEstado(f, 'rechazado')" [disabled]="ocupado() === f.id">Rechazar</button>
                  }
                  @if (avanzado()) {
                    <button type="button" class="boton !px-3 !py-1 text-xs" (click)="verLecturas(f)"><mh-icono nombre="lista" [tamano]="14" /> Lecturas</button>
                    <button type="button" class="boton !px-3 !py-1 text-xs" (click)="editar(f)"><mh-icono nombre="lapiz" [tamano]="14" /> Editar</button>
                    @if (f.estado === 'aprobado' || f.estado === 'rechazado') {
                      <button type="button" class="boton !px-3 !py-1 text-xs" (click)="cambiarEstado(f, 'pendiente')" [disabled]="ocupado() === f.id">Devolver a pendiente</button>
                    }
                  }
                </div>
              </td>
            </tr>
          } @empty {
            <tr><td colspan="4" class="py-8 text-center text-mh-text-muted">{{ cargando() ? 'Cargando fuentes…' : 'Ninguna fuente coincide.' }}</td></tr>
          }
        </tbody>
      </table>
    </div>

    <div aria-live="polite">
      @if (prueba(); as p) {
        <section class="mt-8 rounded-mh-lg border border-mh-border-subtle bg-mh-surface p-5" aria-labelledby="titulo-prueba">
          <div class="flex flex-wrap items-center gap-3">
            <h3 id="titulo-prueba" class="text-base">Prueba en seco · {{ p.fuente.nombre }}</h3>
            <mh-chip [texto]="p.resultado.replace('_', ' ')" [tono]="tonoResultado(p.resultado)" />
            <mh-chip [texto]="textoRobots[p.robots].texto" [tono]="textoRobots[p.robots].tono" icono="radar" />
            <span class="text-sm text-mh-text-muted">{{ p.formato ?? 'formato desconocido' }} · {{ p.leidos }} leídos · {{ p.llamadas }} llamadas</span>
            <button type="button" class="boton ml-auto !px-3 !py-1 text-xs" (click)="prueba.set(null)" aria-label="Cerrar resultado de la prueba"><mh-icono nombre="cerrar" [tamano]="14" /></button>
          </div>
          @if (p.error) {
            <p class="mt-3 rounded-mh-md border border-mh-error/40 bg-mh-error/10 px-3 py-2 text-sm text-mh-error">{{ p.error }}</p>
          }
          <div class="mt-5 grid gap-6 lg:grid-cols-[3fr_2fr]">
            <div>
              <h4 class="text-sm font-semibold">Aceptados ({{ p.aceptados.length }})</h4>
              <ol class="mt-2 divide-y divide-mh-border-subtle">
                @for (a of p.aceptados; track a.id) {
                  <li class="py-2.5">
                    <a [href]="a.enlace" target="_blank" rel="noopener noreferrer nofollow" class="font-medium">{{ a.titulo }}</a>
                    @if (a.resumen) { <p class="mt-1 text-sm text-mh-text-muted">{{ a.resumen }}</p> }
                    <div class="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-mh-text-muted">
                      <span>{{ fecha(a.fechaPublicacion) }}</span>
                      @for (c of a.categorias; track c) { <mh-chip [texto]="c" tono="info" /> }
                      @for (e of a.etiquetas; track e) { <mh-chip [texto]="'#' + e" /> }
                    </div>
                  </li>
                } @empty {
                  <li class="py-3 text-sm text-mh-text-muted">Ninguno.</li>
                }
              </ol>
            </div>
            <div>
              <h4 class="text-sm font-semibold">Rechazados ({{ p.rechazados.length }})</h4>
              <ul class="mt-2 divide-y divide-mh-border-subtle">
                @for (r of p.rechazados; track $index) {
                  <li class="py-2.5 text-sm"><span class="block">{{ r.titulo || '(sin titular)' }}</span><span class="text-xs text-mh-warning">{{ r.motivo }}</span></li>
                } @empty {
                  <li class="py-3 text-sm text-mh-text-muted">Ninguno.</li>
                }
              </ul>
            </div>
          </div>
        </section>
      }

      @if (lecturas(); as l) {
        <section class="mt-8 rounded-mh-lg border border-mh-border-subtle bg-mh-surface p-5" aria-labelledby="titulo-lecturas">
          <div class="flex items-center gap-3">
            <h3 id="titulo-lecturas" class="text-base">Lecturas de {{ l.fuente }}</h3>
            <button type="button" class="boton ml-auto !px-3 !py-1 text-xs" (click)="lecturas.set(null)" aria-label="Cerrar lecturas"><mh-icono nombre="cerrar" [tamano]="14" /></button>
          </div>
          <div class="mt-3 overflow-x-auto">
            <table class="tabla">
              <thead><tr><th scope="col">Inicio</th><th scope="col">Modo</th><th scope="col">Resultado</th><th scope="col">Leídos</th><th scope="col">Aceptados</th><th scope="col">Rechazados</th><th scope="col">Llamadas</th><th scope="col">Error</th></tr></thead>
              <tbody>
                @for (x of l.filas; track x.id) {
                  <tr>
                    <td class="whitespace-nowrap">{{ fecha(x.inicio) }}</td><td>{{ x.modo }}</td>
                    <td><mh-chip [texto]="x.resultado.replace('_', ' ')" [tono]="tonoResultado(x.resultado)" /></td>
                    <td class="tabular-nums">{{ x.leidos }}</td><td class="tabular-nums">{{ x.aceptados }}</td><td class="tabular-nums">{{ x.rechazados }}</td><td class="tabular-nums">{{ x.llamadas }}</td>
                    <td class="text-xs text-mh-error">{{ x.error_sanitizado ?? '' }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="8" class="py-6 text-center text-mh-text-muted">Sin lecturas todavía.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      }
    </div>
  `,
})
export class PestanaFuentes {
  private readonly cliente = inject(ClienteAdmin);
  private readonly interaccion = inject(InteraccionAdmin);
  /** Muestra los controles técnicos (lecturas, robots, edición). */
  readonly avanzado = input(false);
  protected readonly aprobando = signal(false);
  protected readonly publicando = signal(false);
  protected readonly resumenPublicacion = signal<ResumenPublicacion | null>(null);
  protected readonly chipRecomendacion = chipRecomendacion;
  protected readonly fuentes = signal<Fuente[]>([]);
  protected readonly cargando = signal(false);
  protected readonly ocupado = signal<string | null>(null);
  protected readonly seleccion = signal<string | null>(null);
  protected readonly texto = signal('');
  protected readonly filtro = signal<EstadoFuente | ''>('');
  protected readonly prueba = signal<ResultadoPrueba | null>(null);
  protected readonly lecturas = signal<{ fuente: string; filas: Lectura[] } | null>(null);
  protected readonly formulario = signal<{ id: string | null; datos: DatosFuente } | null>(null);
  protected readonly idNueva = signal('');
  protected readonly chipFuente = chipFuente;
  protected readonly textoRobots = textoRobots;
  protected readonly accionesEstado = accionesEstado;
  protected readonly tonoResultado = tonoResultado;
  protected readonly fecha = fechaCorta;
  protected readonly categorias = categoriasNoticias;
  protected readonly formatos = ['auto', 'rss', 'atom', 'jsonfeed'] as const;
  protected readonly filtrosEstado: { valor: EstadoFuente | ''; texto: string }[] = [
    { valor: '', texto: 'Todas' },
    { valor: 'pendiente', texto: 'Pendientes' },
    { valor: 'aprobado', texto: 'Aprobadas' },
    { valor: 'pausado', texto: 'Pausadas' },
    { valor: 'rechazado', texto: 'Rechazadas' },
  ];

  private readonly pendientes = computed(() => this.fuentes().filter((f) => f.estado === 'pendiente' && !f.esEjemplo && this.aprobable(f)));
  protected readonly recomendadas = computed(() => this.pendientes().filter((f) => f.recomendacion === 'recomendada'));
  /** Solo las «con reservas» cuya página de términos se vio: el servidor aplica la misma regla. */
  protected readonly conReservas = computed(() => this.pendientes().filter((f) => f.recomendacion === 'con_reservas' && f.urlTerminos !== null));
  protected readonly aprobadas = computed(() => this.fuentes().filter((f) => f.estado === 'aprobado').length);

  protected readonly filtradas = computed(() => {
    const q = this.texto().trim().toLowerCase();
    return this.fuentes().filter(
      (f) => (!this.filtro() || f.estado === this.filtro()) && (!q || `${f.id} ${f.nombre} ${f.editor}`.toLowerCase().includes(q)),
    );
  });

  constructor() {
    void this.cargar();
  }

  cuenta(estado: EstadoFuente | ''): number {
    return estado ? this.fuentes().filter((f) => f.estado === estado).length : this.fuentes().length;
  }

  /** Tiene términos revisados: resumen suficiente y página (o constancia de que no existe). */
  private aprobable(f: Fuente): boolean {
    return f.notasTerminos.length >= 20 && (f.urlTerminos !== null || f.recomendacion !== null);
  }

  async aprobar(f: Fuente): Promise<void> {
    // Una fuente nueva sin términos no se aprueba a ciegas: se abre su ficha con la ayuda.
    if (!f.esEjemplo && !this.aprobable(f)) {
      this.interaccion.avisar('error', 'Antes de aprobarla, anota la página de términos del medio y qué dicen. Te abrimos la ficha.');
      this.editar(f);
      return;
    }
    const noRecomendada = f.recomendacion === 'no_recomendada';
    const r = await this.interaccion.confirmar({
      titulo: noRecomendada ? `¿Aprobar «${f.nombre}» aunque no se recomienda?` : `Aprobar «${f.nombre}»`,
      mensaje: `${f.notasTerminos || 'Fuente de ejemplo para pruebas.'}\n\n${noRecomendada ? 'Sus términos desaconsejan este uso. Aprobarla es decisión tuya y bajo tu responsabilidad.' : 'Se mostrará solo titular, extracto breve y enlace con crédito.'}`,
      accion: noRecomendada ? 'Aprobar de todos modos' : 'Aprobar',
      peligro: noRecomendada,
    });
    if (!r) return;
    await this.enviarEstado(f, 'aprobado', undefined, noRecomendada);
  }

  async aprobarRecomendadas(conReservas: boolean): Promise<void> {
    const lista = conReservas ? [...this.recomendadas(), ...this.conReservas()] : this.recomendadas();
    const r = await this.interaccion.confirmar({
      titulo: `Aprobar ${lista.length} ${lista.length === 1 ? 'fuente' : 'fuentes'}`,
      mensaje: `${lista.map((f) => `• ${f.nombre}`).join('\n')}\n\nSe leerán sus feeds públicos y se mostrará solo titular, extracto breve y enlace con crédito.${conReservas ? ' Algunas tienen términos restrictivos: es una decisión tuya.' : ''} Las no recomendadas quedan fuera.`,
      accion: 'Aprobar',
    });
    if (!r) return;
    this.aprobando.set(true);
    try {
      const { aprobadas } = await this.cliente.pedir<{ aprobadas: { id: string }[] }>('POST', '/fuentes/aprobar-recomendadas', { incluirConReservas: conReservas });
      this.interaccion.avisar('exito', aprobadas.length ? `${aprobadas.length} ${aprobadas.length === 1 ? 'fuente aprobada' : 'fuentes aprobadas'}. Ya puedes publicar noticias.` : 'No había nada nuevo que aprobar.');
      await this.cargar();
    } catch (e) {
      this.interaccion.avisar('error', mensajeDeError(e));
    } finally {
      this.aprobando.set(false);
    }
  }

  async publicarAhora(): Promise<void> {
    this.publicando.set(true);
    try {
      this.resumenPublicacion.set(await this.cliente.pedir<ResumenPublicacion>('POST', '/noticias/recopilar-y-publicar', {}));
      this.interaccion.avisar('exito', 'Noticias publicadas.');
      void this.cargar();
    } catch (e) {
      this.interaccion.avisar('error', mensajeDeError(e));
    } finally {
      this.publicando.set(false);
    }
  }

  destinos(f: Fuente): EstadoFuente[] {
    return (['aprobado', 'pausado', 'rechazado', 'pendiente'] as const).filter((d) => d !== f.estado && !(f.estado === 'pendiente' && d === 'pausado'));
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      this.fuentes.set(await this.cliente.pedir<Fuente[]>('GET', '/fuentes'));
    } catch (e) {
      this.interaccion.avisar('error', mensajeDeError(e));
    } finally {
      this.cargando.set(false);
    }
  }

  async probar(f: Fuente): Promise<void> {
    this.ocupado.set(f.id);
    this.seleccion.set(f.id);
    try {
      this.prueba.set(await this.cliente.pedir<ResultadoPrueba>('POST', `/fuentes/${f.id}/probar`));
      mostrar('titulo-prueba');
      void this.cargar(); // el resultado de robots se guarda en la fuente
    } catch (e) {
      this.interaccion.avisar('error', mensajeDeError(e));
    } finally {
      this.ocupado.set(null);
    }
  }

  async verLecturas(f: Fuente): Promise<void> {
    this.seleccion.set(f.id);
    try {
      const { lecturas } = await this.cliente.pedir<{ lecturas: Lectura[] }>('GET', `/ejecuciones?fuente=${encodeURIComponent(f.id)}&limite=30`);
      this.lecturas.set({ fuente: f.nombre, filas: lecturas });
      mostrar('titulo-lecturas');
    } catch (e) {
      this.interaccion.avisar('error', mensajeDeError(e));
    }
  }

  async cambiarEstado(f: Fuente, estado: EstadoFuente): Promise<void> {
    const a = accionesEstado[estado];
    const r = await this.interaccion.confirmar({ titulo: `${a.texto} «${f.nombre}»`, mensaje: a.mensaje, accion: a.texto, peligro: a.peligro, conMotivo: true });
    if (!r) return;
    await this.enviarEstado(f, estado, r.motivo);
  }

  private async enviarEstado(f: Fuente, estado: EstadoFuente, motivo?: string, confirmarNoRecomendada = false): Promise<void> {
    this.ocupado.set(f.id);
    try {
      const nueva = await this.cliente.pedir<Fuente>('POST', `/fuentes/${f.id}/estado`, { estado, ...(motivo && { motivo }), ...(confirmarNoRecomendada && { confirmarNoRecomendada: true }) });
      this.fuentes.update((l) => l.map((x) => (x.id === f.id ? nueva : x)));
      this.interaccion.avisar('exito', `«${f.nombre}»: ${chipFuente[estado].texto.toLowerCase()}.`);
    } catch (e) {
      this.interaccion.avisar('error', mensajeDeError(e));
    } finally {
      this.ocupado.set(null);
    }
  }

  nueva(): void {
    this.idNueva.set('');
    this.formulario.set({ id: null, datos: fuenteVacia() });
  }

  editar(f: Fuente): void {
    const { id, estado: _e, esEjemplo: _x, recomendacion: _rec, terminosVerificadosEn: _tv, robots: _r, robotsComprobadoEn: _rc, ultimaLecturaEn: _u, actualizadoEn: _a, ...datos } = f;
    this.formulario.set({ id, datos: structuredClone(datos) });
  }

  campo<K extends keyof DatosFuente>(clave: K, valor: DatosFuente[K]): void {
    this.formulario.update((fm) => (fm ? { ...fm, datos: { ...fm.datos, [clave]: valor } } : fm));
  }

  alternarCategoria(c: string, activa: boolean): void {
    this.formulario.update((fm) => (fm ? { ...fm, datos: { ...fm.datos, categorias: activa ? [...fm.datos.categorias, c] : fm.datos.categorias.filter((x) => x !== c) } } : fm));
  }

  async guardar(): Promise<void> {
    const fm = this.formulario();
    if (!fm) return;
    try {
      if (fm.id) {
        const nueva = await this.cliente.pedir<Fuente>('PUT', `/fuentes/${fm.id}`, fm.datos);
        this.fuentes.update((l) => l.map((x) => (x.id === fm.id ? nueva : x)));
        this.interaccion.avisar('exito', nueva.estado === 'pendiente' ? 'Guardada. Vuelve a estar pendiente de revisión.' : 'Fuente guardada.');
      } else {
        const nueva = await this.cliente.pedir<Fuente>('POST', '/fuentes', { id: this.idNueva(), datos: fm.datos });
        this.fuentes.update((l) => [...l, nueva]);
        this.interaccion.avisar('exito', `«${nueva.nombre}» registrada como pendiente.`);
      }
      this.formulario.set(null);
    } catch (e) {
      this.interaccion.avisar('error', mensajeDeError(e));
    }
  }
}
