import { Component } from '@angular/core';
import { CabeceraPagina } from '../compartido/cabecera-pagina';

interface Fuente {
  nombre: string;
  enlace: string;
  aporta: string;
  licencia?: { nombre: string; enlace: string };
}

const CC_BY = { nombre: 'CC BY 4.0', enlace: 'https://creativecommons.org/licenses/by/4.0/deed.es' };
const CC_BY_SA = { nombre: 'CC BY-SA 4.0', enlace: 'https://creativecommons.org/licenses/by-sa/4.0/deed.es' };
const GEONAMES = 'https://www.geonames.org/';

/**
 * Créditos de todo lo que se publica. Los widgets enlazan aquí (#tipo) en lugar de repetir
 * la atribución: las licencias CC admiten acreditar con un enlace a la página que la contiene.
 * Al publicar un servicio nuevo hay que añadirlo aquí y en LICENCIAS-TERCEROS.md.
 */
@Component({
  selector: 'mh-fuentes',
  imports: [CabeceraPagina],
  template: `
    <mh-cabecera-pagina sobretitulo="Transparencia" titulo="Fuentes de datos">
      De dónde sale cada dato que ves en la API y en los widgets, con su crédito y su licencia.
    </mh-cabecera-pagina>
    <div class="contenedor grid gap-5 py-12 md:grid-cols-2">
      @for (s of publicados; track s.id) {
        <section class="tarjeta scroll-mt-24" [id]="s.id" [attr.aria-labelledby]="'fuente-' + s.id">
          @for (a of s.anclas ?? []; track a) { <span class="block scroll-mt-24" [id]="a"></span> }
          <h2 [id]="'fuente-' + s.id" class="text-lg font-semibold">{{ s.titulo }}</h2>
          <ul class="mt-3 grid gap-3">
            @for (f of s.fuentes; track f.nombre) {
              <li class="text-sm leading-relaxed">
                <a class="font-semibold text-mh-link hover:underline" [href]="f.enlace" target="_blank" rel="noopener">{{ f.nombre }}</a>
                <span class="text-mh-text-muted"> · {{ f.aporta }}@if (f.licencia; as l) { · <a class="underline" [href]="l.enlace" target="_blank" rel="noopener license">{{ l.nombre }}</a>}</span>
              </li>
            }
          </ul>
          @if (s.nota) { <p class="mt-3 text-sm text-mh-text-muted">{{ s.nota }}</p> }
        </section>
      }
    </div>
  `,
})
export class Fuentes {
  private readonly servicios: { id: string; titulo: string; fuentes: Fuente[]; nota?: string; enPruebas?: boolean; anclas?: string[] }[] = [
    {
      id: 'divisas',
      titulo: 'Tipos de cambio',
      fuentes: [
        { nombre: 'Banco Central de Cuba', enlace: 'https://www.bc.gob.cu/tasas-de-cambio', aporta: 'tasas oficial, pública y especial' },
        { nombre: 'CiberCuba', enlace: 'https://www.cibercuba.com/tags/cambio-moneda', aporta: 'tasa informal' },
      ],
      nota: 'La tasa informal es una referencia publicada por un medio de comunicación: no es una tasa oficial ni una cotización operativa.',
    },
    {
      id: 'efemerides',
      titulo: 'Efemérides',
      fuentes: [
        { nombre: 'Wikipedia en español', enlace: 'https://es.wikipedia.org/', aporta: 'textos de los acontecimientos, de sus autores; cada uno enlaza a su artículo', licencia: CC_BY_SA },
        { nombre: 'Wikipedia en inglés', enlace: 'https://en.wikipedia.org/', aporta: 'solo para contrastar las fechas', licencia: CC_BY_SA },
      ],
      nota: 'Los textos de Wikipedia se han recortado y retocado levemente, y se ofrecen con la misma licencia. Los hechos de Cuba anteriores a 2021 son redacción propia a partir de una base de datos de efemérides.',
    },
    {
      id: 'hora',
      titulo: 'Hora mundial',
      fuentes: [
        { nombre: 'IANA', enlace: 'https://www.iana.org/time-zones', aporta: 'base de datos de zonas horarias (dominio público); la hora la calcula ManinHood' },
        { nombre: 'GeoNames', enlace: GEONAMES, aporta: 'ciudades', licencia: CC_BY },
        { nombre: 'Unicode CLDR', enlace: 'https://cldr.unicode.org/', aporta: 'nombres en español', licencia: { nombre: 'Licencia Unicode v3', enlace: 'https://www.unicode.org/license.txt' } },
      ],
    },
    { id: 'tiempo', titulo: 'Tiempo', fuentes: [{ nombre: 'MET Norway', enlace: 'https://api.met.no/', aporta: 'previsión meteorológica', licencia: CC_BY }] },
    {
      id: 'apagones',
      titulo: 'Apagones',
      fuentes: [{ nombre: 'CiberCuba · Observatorio de Apagones', enlace: 'https://www.cibercuba.com/apagones/', aporta: 'situación eléctrica de Cuba, a partir de las cifras de la UNE' }],
    },
    {
      id: 'noticias',
      titulo: 'Noticias',
      fuentes: [
        { nombre: '14ymedio', enlace: 'https://www.14ymedio.com/', aporta: 'titulares y enlaces' },
        { nombre: 'Asere', enlace: 'https://www.asere.com/', aporta: 'titulares y enlaces' },
        { nombre: 'CiberCuba', enlace: 'https://www.cibercuba.com/', aporta: 'titulares y enlaces' },
        { nombre: 'Periódico Cubano', enlace: 'https://www.periodicocubano.com/', aporta: 'titulares y enlaces' },
      ],
      nota: 'Solo se publican titulares con enlace. El contenido pertenece a cada medio, y cada noticia lleva su nombre.',
    },
    {
      id: 'noticias-deportes',
      enPruebas: true,
      titulo: 'Noticias de deportes',
      fuentes: [{ nombre: 'Las mismas fuentes aprobadas de Noticias', enlace: 'https://www.cibercuba.com/', aporta: 'titulares deportivos y enlaces al original' }],
      nota: 'Es la sección de deportes de Noticias, repartida por deporte. Solo titulares con enlace; el contenido pertenece a cada medio.',
    },
    {
      id: 'paises',
      titulo: 'Países, ciudades y códigos postales',
      anclas: ['ciudades', 'codigos-postales'],
      fuentes: [
        { nombre: 'GeoNames', enlace: GEONAMES, aporta: 'datos de países, ciudades y códigos postales', licencia: CC_BY },
        { nombre: 'Unicode CLDR', enlace: 'https://cldr.unicode.org/', aporta: 'nombres en español', licencia: { nombre: 'Licencia Unicode v3', enlace: 'https://www.unicode.org/license.txt' } },
      ],
    },
    {
      id: 'marcadores',
      enPruebas: true,
      titulo: 'Marcadores',
      fuentes: [
        { nombre: 'OpenLigaDB', enlace: 'https://www.openligadb.de/', aporta: 'partidos y resultados del fútbol europeo; datos de voluntarios, ofrecidos aquí también bajo ODbL 1.0', licencia: { nombre: 'ODbL 1.0', enlace: 'https://www.openligadb.de/lizenz' } },
        { nombre: 'balldontlie', enlace: 'https://www.balldontlie.io/', aporta: 'juegos de NBA, MLB y NFL' },
      ],
      nota: 'Datos de voluntarios y de terceros: pueden retrasarse; no son tiempo real ni resultados oficiales.',
    },
    {
      id: 'beisbol-cubano',
      enPruebas: true,
      titulo: 'Béisbol cubano',
      fuentes: [
        { nombre: 'Federación Cubana de Béisbol (beisbolcubano.cu)', enlace: 'https://www.beisbolcubano.cu/', aporta: 'posiciones y estadísticas de la Serie Nacional de Béisbol, recopiladas por ZonaDeStrike' },
      ],
      nota: 'Las estadísticas las extrae ZonaDeStrike de la web de la federación y las envía al hub; las condiciones de uso de la federación están pendientes de revisión.',
    },
    { id: 'horoscopo', titulo: 'Horóscopo', fuentes: [{ nombre: 'ManinHood', enlace: 'https://maninhood-api-hub.pages.dev/', aporta: 'textos propios, solo como entretenimiento' }] },
  ];
  /** `enPruebas` se quita al publicar el servicio: no se acreditan datos que aún no se sirven. */
  protected readonly publicados = this.servicios.filter((s) => !s.enPruebas);
}
