import { beforeAll, describe, expect, it } from 'vitest';
import { AVISO_HOROSCOPO, esquemaDatosHoroscopo, esquemaRespuestaExito, signosHoroscopo } from '@maninhood/contratos';
import { AMOR, ANIMO, APERTURAS, CIERRES, COLORES, CONSEJOS, NUCLEOS, TRABAJO } from '../src/servicios/datos/horoscopo-fragmentos.js';
import { PARAMETROS, componerHoroscopo, fragmentosDelDia, numeroDeDia } from '../src/servicios/horoscopo.js';
import { crearAplicacion, pedir } from './ayudantes.js';

const esPrimo = (n: number) => n > 1 && Array.from({ length: Math.floor(Math.sqrt(n)) - 1 }, (_, i) => i + 2).every((d) => n % d !== 0);
const sumarDias = (fecha: string, dias: number) => new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);
const hoyEnCuba = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Havana', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

describe('banco de fragmentos', () => {
  const listas = { APERTURAS, NUCLEOS, CIERRES, AMOR, TRABAJO, ANIMO, CONSEJOS, COLORES };

  it('cada lista tiene un número primo (> 11) de elementos, sin repetidos ni vacíos: es lo que garantiza la variedad', () => {
    for (const [nombre, lista] of Object.entries(listas)) {
      expect(esPrimo(lista.length) && lista.length > 11, `${nombre} tiene ${lista.length}`).toBe(true);
      expect(new Set(lista).size, `${nombre} repetidos`).toBe(lista.length);
      expect(lista.every((f) => f.trim() === f && f.length > 0)).toBe(true);
    }
  });

  it('las frases son completas y se pueden combinar: empiezan en mayúscula y acaban en punto, sin conectores ni referencias', () => {
    for (const f of [...APERTURAS, ...NUCLEOS, ...CIERRES, ...AMOR, ...TRABAJO, ...CONSEJOS]) {
      expect(f, f).toMatch(/^[¿¡«A-ZÁÉÍÓÚÑ].*[.]$/u);
      expect(f, f).not.toMatch(/^(Además|Pero|Y|Por eso|Entonces|Esto|Eso|Lo anterior|Así)\b/);
    }
  });

  it('no hay género gramatical de la persona ni temas vetados (salud, dinero, juego, embarazo, infidelidad, muerte)', () => {
    const todo = Object.values(listas).flat().join('\n');
    expect(todo).not.toMatch(/\b\w+(?:\/a|\(a\))\b/);
    expect(todo).not.toMatch(
      /\b(enferm\w*|salud|m[eé]dic\w*|medicina\w*|dolor\w*|c[aá]ncer|embaraz\w*|infiel\w*|infidelidad|muert\w*|morir|dinero|plata|ganancia\w*|ganar|premio\w*|loter[ií]a|bolita|apuest\w*|juego de azar|invers\w*|invierte|hered\w*|deuda\w*|abogad\w*|demanda\w*|legal\w*|n[uú]mero de la suerte|suerte)\b/i,
    );
    expect(todo).not.toMatch(/\d/);
  });
});

describe('composición: variedad garantizada en 366 días', () => {
  const inicio = '2028-01-01'; // año bisiesto: 366 días
  const dias = Array.from({ length: 366 }, (_, i) => sumarDias(inicio, i));
  const textos = dias.map((d) => signosHoroscopo.map((s) => componerHoroscopo(s, d)));

  it('el año de prueba tiene 366 días', () => {
    expect(dias.at(-1)).toBe('2028-12-31');
  });

  it('dos signos nunca comparten texto el mismo día (ni una sola frase en ninguna lista)', () => {
    for (const [i, dia] of dias.entries()) {
      expect(new Set(textos[i]?.map((h) => h.texto)).size, `texto ${dia}`).toBe(12);
      for (const lista of Object.keys(PARAMETROS)) {
        const elegidos = signosHoroscopo.map((_, s) => fragmentosDelDia(s, numeroDeDia(dia))[lista as keyof typeof PARAMETROS]);
        expect(new Set(elegidos).size, `${lista} ${dia}`).toBe(12);
      }
    }
  });

  it('un signo no repite un texto completo en ningún tramo de 60 días (ni en los 366)', () => {
    let distintosPorSigno = Infinity;
    signosHoroscopo.forEach((signo, s) => {
      const delSigno = textos.map((dia) => dia[s]?.texto);
      distintosPorSigno = Math.min(distintosPorSigno, new Set(delSigno).size);
      for (let i = 0; i < delSigno.length; i++) {
        const ventana = delSigno.slice(i, i + 60);
        expect(new Set(ventana).size, `${signo} desde ${dias[i]}`).toBe(ventana.length);
      }
    });
    expect(distintosPorSigno).toBe(366);
  });

  it('cada frase cambia de un día al siguiente y la frase suelta más repetida vuelve cada n días como mínimo', () => {
    const apertura = (s: number, d: number) => fragmentosDelDia(s, numeroDeDia(dias[d] ?? '')).apertura;
    for (let d = 1; d < dias.length; d++) expect(apertura(0, d)).not.toBe(apertura(0, d - 1));
    // Distancia mínima entre dos apariciones de la misma apertura para un signo: n de la lista más corta del texto.
    const ultima = new Map<string, number>();
    let minimo = Infinity;
    dias.forEach((_, d) => {
      const a = apertura(3, d);
      minimo = Math.min(minimo, d - (ultima.get(a) ?? -Infinity));
      ultima.set(a, d);
    });
    expect(minimo).toBe(APERTURAS.length);
    // eslint-disable-next-line no-console -- cifras de variedad para el informe de la entrega
    console.info(`Variedad (366 días × 12 signos): ${new Set(textos.flat().map((h) => h.texto)).size} textos distintos de ${366 * 12}; mínimo ${minimo} días hasta repetir una apertura de un signo; combinaciones por signo ${APERTURAS.length * NUCLEOS.length * CIERRES.length}`);
  });

  it('es determinista: misma fecha y signo, mismo texto', () => {
    expect(componerHoroscopo('leo', '2026-12-21')).toEqual(componerHoroscopo('leo', '2026-12-21'));
    expect(componerHoroscopo('leo', '2026-12-21').texto).not.toBe(componerHoroscopo('leo', '2026-12-22').texto);
  });
});

describe('/v1/horoscopo', () => {
  let clave = '';
  beforeAll(async () => {
    ({ clave } = await crearAplicacion({ limiteDiario: 1000, servicios: ['horoscopo'] }));
  });
  const listar = async (consulta: string) => esquemaRespuestaExito(esquemaDatosHoroscopo).parse(await (await pedir(`/v1/horoscopo${consulta}`, { clave })).json());

  it('devuelve el horóscopo de un signo con el aviso de entretenimiento y la fuente ManinHood', async () => {
    const r = await pedir('/v1/horoscopo?signo=cancer', { clave });
    expect(r.status).toBe(200);
    const cuerpo = esquemaRespuestaExito(esquemaDatosHoroscopo).parse(await r.json());
    expect(cuerpo.datos).toHaveLength(1);
    expect(cuerpo.datos[0]).toMatchObject({ signo: 'cancer', nombre: 'Cáncer', simbolo: '♋', elemento: 'agua', fecha: hoyEnCuba(), fechas: '21 de junio – 22 de julio' });
    expect(cuerpo.datos[0]?.texto?.split('. ').length).toBe(3);
    expect(cuerpo.datos[0]).not.toHaveProperty('numero');
    expect(cuerpo.metadatos.advertencias).toEqual([AVISO_HOROSCOPO]);
    expect(cuerpo.metadatos.fuentes[0]?.nombre).toBe('ManinHood');
    expect(cuerpo.metadatos.desactualizado).toBe(false);
    expect(AVISO_HOROSCOPO).toBe('Contenido de entretenimiento de redacción propia; no es una predicción ni un consejo profesional.');
  });

  it('sin signo devuelve los doce, con textos distintos, y acepta mayúsculas y acentos', async () => {
    const todos = await listar('');
    expect(todos.datos.map((h) => h.signo)).toEqual([...signosHoroscopo]);
    expect(new Set(todos.datos.map((h) => h.texto)).size).toBe(12);
    expect((await listar('?signo=G%C3%A9minis')).datos[0]).toMatchObject({ signo: 'geminis', nombre: 'Géminis' });
    expect((await listar('?signo=ESCORPIO')).datos[0]?.signo).toBe('escorpio');
  });

  it('campos limita la respuesta y siempre incluye el signo', async () => {
    expect((await listar('?signo=leo&campos=texto,color')).datos).toEqual([{ signo: 'leo', texto: expect.any(String), color: expect.any(String) }]);
  });

  it('una fecha concreta da siempre el mismo texto que la composición local', async () => {
    const fecha = sumarDias(hoyEnCuba(), -3);
    const a = (await listar(`?signo=virgo&fecha=${fecha}`)).datos[0];
    expect(a).toEqual(componerHoroscopo('virgo', fecha));
    expect((await listar(`?signo=virgo&fecha=${fecha}`)).datos[0]).toEqual(a);
  });

  it('admite de 7 días atrás a 1 día después de hoy (hora de Cuba) y rechaza el resto con 422', async () => {
    const hoy = hoyEnCuba();
    for (const desplazamiento of [-7, 0, 1]) expect((await pedir(`/v1/horoscopo?signo=aries&fecha=${sumarDias(hoy, desplazamiento)}`, { clave })).status).toBe(200);
    for (const desplazamiento of [-8, 2, 400]) {
      const r = await pedir(`/v1/horoscopo?signo=aries&fecha=${sumarDias(hoy, desplazamiento)}`, { clave });
      expect(r.status).toBe(422);
      expect(await r.json()).toMatchObject({ error: { codigo: 'FECHA_NO_ADMITIDA' } });
    }
    const imposible = await pedir('/v1/horoscopo?fecha=2026-02-30', { clave });
    expect(imposible.status).toBe(422);
    expect(await imposible.json()).toMatchObject({ error: { codigo: 'FECHA_NO_ADMITIDA' } });
  });

  it('un rechazo 422 no consume cuota; una petición válida cuesta una unidad', async () => {
    const antes = Number((await pedir('/v1/horoscopo?signo=leo', { clave })).headers.get('X-Cuota-Restante'));
    const rechazada = await pedir('/v1/horoscopo?fecha=1999-01-01', { clave });
    expect(rechazada.status).toBe(422);
    const despues = Number((await pedir('/v1/horoscopo?signo=leo', { clave })).headers.get('X-Cuota-Restante'));
    expect(despues).toBe(antes - 1);
  });

  it.each([
    '/v1/horoscopo?signo=ofiuco',
    '/v1/horoscopo?signo=aries&signo=leo',
    '/v1/horoscopo?fecha=hoy',
    '/v1/horoscopo?fecha=2026-1-1',
    '/v1/horoscopo?numero=1',
    '/v1/horoscopo?campos=numero',
    '/v1/horoscopo?cantidad=3',
  ])('%s → 400', async (ruta) => {
    const r = await pedir(ruta, { clave });
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ error: { codigo: 'PARAMETRO_NO_VALIDO' } });
  });

  it('sin clave → 401 y con una clave sin permiso sobre el servicio → 403', async () => {
    expect((await pedir('/v1/horoscopo')).status).toBe(401);
    const { clave: sinPermiso } = await crearAplicacion({ servicios: ['hora'] });
    expect((await pedir('/v1/horoscopo', { clave: sinPermiso })).status).toBe(403);
  });
});
