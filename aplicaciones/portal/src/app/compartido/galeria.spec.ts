import { describe, expect, it } from 'vitest';
import { tipos } from '../../../../widgets/src/nucleo/tipos';
import { catalogo } from '../catalogo';
import { aParametros, atributosElegidos, codigo, COLOR_MARCA, escapar, fichasPublicadas, filtrar, leerEstado, urlDeApi, widgetDe, WIDGETS, type Ajustes, type WidgetGaleria } from './galeria';

const ajustes = (cambios: Partial<Ajustes> = {}): Ajustes => ({ valores: {}, vista: 'tarjeta', tema: 'claro', color: COLOR_MARCA, ...cambios });
const widget = (tipo: string) => widgetDe(tipo) as WidgetGaleria;
const HOY = new Date(2026, 11, 22);

describe('estado de la galería en la URL', () => {
  it('lo desconocido vuelve a su valor por defecto', () => {
    expect(leerEstado({ vista: 'x', tema: '<b>', widget: 'inexistente' })).toEqual({ q: '', categoria: '', vista: 'tarjeta', tema: 'claro', widget: null });
  });

  it('ida y vuelta, omitiendo los valores por defecto', () => {
    const estado = leerEstado({ q: 'luz', categoria: 'Cuba', vista: 'cintillo', tema: 'oscuro', widget: 'tiempo' });
    expect(leerEstado(aParametros(estado))).toEqual(estado);
    expect(aParametros(leerEstado({}))).toEqual({});
  });
});

describe('variantes de un mismo tipo', () => {
  it('cada una tiene su identificador en la URL y el enlace antiguo por tipo sigue valiendo', () => {
    expect(leerEstado({ widget: 'beisbol-jonrones' }).widget).toBe('beisbol-jonrones');
    expect(leerEstado({ widget: 'beisbol-cubano' }).widget).toBe('beisbol-cubano');
  });

  it('el código y la URL REST llevan los atributos de la variante', () => {
    const [bloque] = codigo('html', widget('beisbol-efectividad'), ajustes(), '', 'https://api.prueba').bloques;
    for (const t of ['tipo="beisbol-cubano"', 'categoria="pitcheo"', 'estadistica="pcl"']) expect(bloque?.codigo).toContain(t);
    expect(urlDeApi(widget('beisbol-jonrones'), ajustes(), 'https://api.prueba')).toBe('https://api.prueba/v1/beisbol-cubano/lideres?categoria=bateo&estadistica=hr&cantidad=5');
  });
});

describe('fichas y filtros', () => {
  const fichas = fichasPublicadas(catalogo);

  it('hay widget para cada servicio publicado y ninguno para los que están por llegar', () => {
    expect([...new Set(fichas.map((f) => f.tipo))].sort()).toEqual(catalogo.filter((e) => e.estado !== 'proximamente').map((e) => e.slug).sort());
    expect(Object.keys(tipos).sort()).toEqual([...new Set(WIDGETS.map((w) => w.tipo))].sort());
    expect(new Set(WIDGETS.map((w) => w.id)).size).toBe(WIDGETS.length);
  });

  it('los deportivos no aparecen hasta que el catálogo vivo los publique', () => {
    expect(fichas.map((f) => f.tipo)).not.toContain('marcadores');
    const publicado = fichasPublicadas(catalogo.map((e) => ({ ...e, estado: 'disponible' as const })));
    for (const tipo of ['marcadores', 'beisbol-cubano', 'noticias-deportes']) expect(publicado.map((f) => f.tipo)).toContain(tipo);
  });

  it('busca sin acentos y combina con la categoría', () => {
    expect(filtrar(fichas, 'pais', '').map((f) => f.tipo)).toContain('paises');
    expect(filtrar(fichas, '', 'Cuba').map((f) => f.tipo)).toEqual(['divisas', 'apagones', 'tiempo', 'noticias', 'efemerides']);
    expect(filtrar(fichas, 'horoscopo', 'Cuba')).toEqual([]);
  });

  it('cada valor ofrecido lo acepta el widget', () => {
    for (const w of WIDGETS) {
      for (const o of w.opciones) {
        for (const [valor] of o.valores ?? []) if (valor) expect(tipos[w.tipo].filtros[o.nombre]?.test(valor), `${w.tipo} ${o.nombre}=${valor}`).toBe(true);
      }
    }
  });
});

describe('código para copiar', () => {
  it('HTML con los atributos elegidos y un marcador en lugar de la clave', () => {
    const [bloque] = codigo('html', widget('tiempo'), ajustes({ valores: { 'ciudad-id': 'madrid-es' }, vista: 'compacto', tema: 'oscuro' }), 'https://portal.prueba', 'https://api.prueba').bloques;
    expect(bloque?.codigo).toContain('<script src="https://portal.prueba/widgets/v1.js" defer></script>');
    for (const t of ['tipo="tiempo"', 'clave-publica="mhhub_pub_TU_CLAVE_PUBLICA"', 'ciudad-id="madrid-es"', 'distribucion="compacto"', 'tema="oscuro"']) expect(bloque?.codigo).toContain(t);
    expect(bloque?.codigo).not.toContain('color=');
  });

  it('descarta valores no válidos y escapa lo que se inserta', () => {
    expect(atributosElegidos(widget('codigos-postales'), { codigo: '"><script>' })).toEqual({});
    expect(escapar('"><script>')).toBe('&quot;&gt;&lt;script&gt;');
  });

  it('REST usa los nombres de parámetro y valores por defecto del widget', () => {
    expect(urlDeApi(widget('tiempo'), ajustes(), 'https://api.prueba')).toBe('https://api.prueba/v1/tiempo?ciudadId=la-habana-cu&dias=2');
    expect(urlDeApi(widget('efemerides'), ajustes({ valores: { 'tipo-efemeride': 'cuba' } }), 'https://api.prueba', HOY)).toBe('https://api.prueba/v1/efemerides?cantidad=5&tipo=cuba&dia=22&mes=12');
    expect(urlDeApi(widget('apagones'), ajustes(), 'https://api.prueba')).toBe('https://api.prueba/v1/apagones');
    const bloques = codigo('rest', widget('paises'), ajustes(), '', 'https://api.prueba').bloques;
    expect(bloques.map((b) => b.codigo).join()).toContain("'https://api.prueba/v1/paises?codigo=CU'");
  });
});
