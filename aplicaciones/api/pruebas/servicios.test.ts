import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';
import { esquemaDatosEfemerides, esquemaDatosCiudades, esquemaDatosCodigosPostales, esquemaDatosHora, esquemaDatosPaises, esquemaDatosZonasHora, esquemaRespuestaExito } from '@maninhood/contratos';
import { horaEnZona } from '../src/servicios/hora.js';
import { activarServicio, crearAplicacion, guardarCiudades, guardarCodigosPostales, guardarEfemerides, pedir } from './ayudantes.js';

let clave = '';
beforeAll(async () => {
  await activarServicio('efemerides');
  await guardarEfemerides();
  await guardarCiudades();
  await guardarCodigosPostales();
  ({ clave } = await crearAplicacion({ limiteDiario: 1000, servicios: ['hora', 'efemerides', 'divisas', 'paises', 'ciudades', 'codigos-postales'] }));
});

describe('/v1/paises', () => {
  const listar = async (consulta: string) => esquemaRespuestaExito(esquemaDatosPaises).parse(await (await pedir(`/v1/paises${consulta}`, { clave })).json());

  it('devuelve la ficha completa de un país, con bandera y zonas horarias', async () => {
    const r = await pedir('/v1/paises?codigo=cu', { clave });
    expect(r.status).toBe(200);
    const cuerpo = esquemaRespuestaExito(esquemaDatosPaises).parse(await r.json());
    expect(cuerpo.datos).toMatchObject([
      {
        codigo: 'CU', codigoAlfa3: 'CUB', nombre: 'Cuba', capital: 'La Habana', continente: 'América del Norte', continenteCodigo: 'NA',
        moneda: 'CUP', prefijoTelefonico: '+53', dominio: '.cu', zonasHorarias: ['America/Havana'], bandera: '🇨🇺',
      },
    ]);
    expect(cuerpo.datos[0]?.idiomas?.[0]).toEqual({ codigo: 'es', nombre: 'español' });
    expect(cuerpo.datos[0]?.poblacion).toBeGreaterThan(1_000_000);
    expect(cuerpo.metadatos.fuentes[0]?.nombre).toBe('GeoNames');
  });

  it('codigo admite varios valores; uno desconocido se avisa sin fallar', async () => {
    const cuerpo = await listar('?codigo=ES,mx,ZZ&campos=nombre');
    expect(cuerpo.datos).toEqual([{ codigo: 'ES', nombre: 'España' }, { codigo: 'MX', nombre: 'México' }]);
    expect(cuerpo.metadatos.advertencias?.[0]).toContain('ZZ');
  });

  it('continente y q (sin acentos ni mayúsculas) filtran y paginan', async () => {
    const sur = await listar('?continente=sa&campos=nombre&cantidad=50');
    expect(sur.datos.map((p) => p.nombre)).toContain('Uruguay');
    expect(sur.datos.map((p) => p.nombre)).not.toContain('Cuba');
    expect((await listar('?q=REPUBLICA%20DOMINICANA&campos=codigo')).datos).toEqual([{ codigo: 'DO' }]);
    expect((await listar('?q=panama&campos=codigo')).datos).toEqual([{ codigo: 'PA' }]);
    const pagina = await listar('?cantidad=10&campos=codigo');
    expect(pagina.datos).toHaveLength(10);
    expect(pagina.metadatos.paginacion?.hayMas).toBe(true);
    expect((await listar('?cantidad=10&pagina=2&campos=codigo')).datos[0]?.codigo).not.toBe(pagina.datos[0]?.codigo);
  });

  it('campos limita la respuesta y siempre incluye codigo', async () => {
    expect((await listar('?codigo=CU&campos=moneda,bandera')).datos).toEqual([{ codigo: 'CU', moneda: 'CUP', bandera: '🇨🇺' }]);
  });

  it('cuenta una unidad de cuota por petición', async () => {
    const antes = Number((await pedir('/v1/paises?codigo=CU', { clave })).headers.get('X-Cuota-Restante'));
    const despues = Number((await pedir('/v1/paises?codigo=CU', { clave })).headers.get('X-Cuota-Restante'));
    expect(despues).toBe(antes - 1);
  });

  it.each([
    '/v1/paises?desconocido=1',
    '/v1/paises?codigo=ESP',
    '/v1/paises?codigo=ES&codigo=CU',
    '/v1/paises?continente=XX',
    '/v1/paises?q=a',
    '/v1/paises?campos=inexistente',
    '/v1/paises?cantidad=0',
    '/v1/paises?pagina=11',
  ])('%s → 400', async (ruta) => {
    const r = await pedir(ruta, { clave });
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ error: { codigo: 'PARAMETRO_NO_VALIDO' } });
  });

  it('sin clave → 401 antes de leer datos', async () => {
    expect((await pedir('/v1/paises')).status).toBe(401);
  });
});

describe('/v1/ciudades', () => {
  const listar = async (consulta: string) => esquemaRespuestaExito(esquemaDatosCiudades).parse(await (await pedir(`/v1/ciudades${consulta}`, { clave })).json());

  it('lista las ciudades de un país por población, con capital y zona horaria', async () => {
    const r = await pedir('/v1/ciudades?pais=cu', { clave });
    expect(r.status).toBe(200);
    const cuerpo = esquemaRespuestaExito(esquemaDatosCiudades).parse(await r.json());
    expect(cuerpo.datos[0]).toMatchObject({ id: 3553478, nombre: 'La Habana', region: 'La Habana', pais: 'CU', zonaHoraria: 'America/Havana', esCapital: true });
    expect(cuerpo.datos[0]?.latitud).toBeCloseTo(23.13, 1);
    const poblaciones = cuerpo.datos.map((c) => c.poblacion ?? 0);
    expect(poblaciones).toEqual([...poblaciones].sort((a, b) => b - a));
    expect(cuerpo.metadatos.fuentes[0]?.nombre).toBe('GeoNames');
  });

  it('q busca por prefijo sin acentos y region filtra por nombre sin acentos', async () => {
    expect((await listar('?pais=CU&q=CAMAGUEY&campos=nombre,region')).datos).toEqual([{ id: expect.any(Number), nombre: 'Camagüey', region: 'Camagüey' }]);
    const madrid = await listar('?pais=ES&region=castille%20and%20leon&campos=nombre');
    expect(madrid.datos.map((c) => c.nombre)).toContain('Valladolid');
    expect(madrid.datos.map((c) => c.nombre)).not.toContain('Madrid');
  });

  it('devuelve los nombres en español y q acepta también la forma anterior y omite el artículo inicial', async () => {
    for (const q of ['habana', 'la%20habana', 'Havana', 'HAV']) {
      // Primero la más poblada; «La Habana Vieja» también empieza por «habana» sin el artículo.
      expect((await listar(`?pais=CU&q=${q}&campos=nombre,region`)).datos[0]).toEqual({ id: 3553478, nombre: 'La Habana', region: 'La Habana' });
    }
    // Con alternativa y sin ella (Camagüey no cambia de nombre).
    expect((await listar('?pais=US&q=new%20york&campos=nombre')).datos.map((c) => c.nombre)).toEqual(['Nueva York']);
    expect((await listar('?pais=US&q=nueva%20y&campos=nombre')).datos.map((c) => c.nombre)).toEqual(['Nueva York']);
    // Ciudad sin nombre español en GeoNames: se conserva el nombre original.
    expect((await listar('?pais=ES&q=gamonal&campos=nombre')).datos.map((c) => c.nombre)).toEqual(['Gamonal de Ríopico']);
    expect((await listar('?pais=US&q=phoenix&campos=nombre')).datos.map((c) => c.nombre)).toEqual(['Phoenix']);
    // Sin país (índice de 100 000): ambas formas.
    for (const q of ['habana', 'havana', 'nueva york', 'new york']) {
      expect((await listar(`?q=${encodeURIComponent(q)}&campos=nombre,pais`)).datos.some((c) => c.pais === (q.includes('york') ? 'US' : 'CU'))).toBe(true);
    }
  });

  it('region acepta el nombre español, el anterior y el español con su tipo administrativo', async () => {
    for (const region of ['La%20Habana', 'habana', 'Havana', 'Provincia%20de%20La%20Habana']) {
      expect((await listar(`?pais=CU&region=${region}&campos=nombre`)).datos.map((c) => c.nombre)).toContain('La Habana');
    }
    const castilla = await listar('?pais=ES&region=castilla%20y%20leon&campos=nombre,region');
    expect(castilla.datos.map((c) => c.nombre)).toContain('Valladolid');
    expect(castilla.datos.every((c) => c.region === 'Castilla y León')).toBe(true);
    expect((await listar('?pais=ES&region=Comunidad%20Aut%C3%B3noma%20de%20Madrid&campos=nombre')).datos.map((c) => c.nombre)).toEqual(['Madrid']);
  });

  it('poblacionMinima, paginación y campos', async () => {
    const grandes = await listar('?pais=ES&poblacionMinima=500000&campos=nombre,poblacion');
    expect(grandes.datos.map((c) => c.nombre)).toContain('Madrid');
    expect(grandes.datos.every((c) => (c.poblacion ?? 0) >= 500000)).toBe(true);
    const p1 = await listar('?pais=US&cantidad=5&campos=nombre');
    expect(p1.datos).toHaveLength(5);
    expect(p1.metadatos.paginacion?.hayMas).toBe(true);
    expect((await listar('?pais=US&cantidad=5&pagina=2&campos=nombre')).datos[0]?.id).not.toBe(p1.datos[0]?.id);
  });

  it('q sin pais busca solo entre las ciudades grandes y lo avisa; país sin ciudades avisa', async () => {
    const r = await listar('?q=santiago%20de%20cu&campos=nombre,pais');
    expect(r.datos).toMatchObject([{ nombre: 'Santiago de Cuba', pais: 'CU' }]);
    expect(r.metadatos.advertencias?.[0]).toContain('100');
    const vacio = await listar('?pais=AQ&campos=nombre');
    expect(vacio.datos).toEqual([]);
    expect(vacio.metadatos.advertencias?.[0]).toContain('AQ');
  });

  it('cuenta una unidad de cuota por petición', async () => {
    const antes = Number((await pedir('/v1/ciudades?pais=CU', { clave })).headers.get('X-Cuota-Restante'));
    const despues = Number((await pedir('/v1/ciudades?pais=CU', { clave })).headers.get('X-Cuota-Restante'));
    expect(despues).toBe(antes - 1);
  });

  it.each([
    '/v1/ciudades',
    '/v1/ciudades?q=ma',
    '/v1/ciudades?region=Madrid',
    '/v1/ciudades?pais=ESP',
    '/v1/ciudades?pais=ES&pais=CU',
    '/v1/ciudades?pais=ES&poblacionMinima=-1',
    '/v1/ciudades?pais=ES&desconocido=1',
    '/v1/ciudades?pais=ES&campos=inexistente',
    '/v1/ciudades?pais=ES&cantidad=51',
  ])('%s → 400', async (ruta) => {
    const r = await pedir(ruta, { clave });
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ error: { codigo: 'PARAMETRO_NO_VALIDO' } });
  });
});

describe('/v1/codigos-postales', () => {
  const listar = async (consulta: string) => esquemaRespuestaExito(esquemaDatosCodigosPostales).parse(await (await pedir(`/v1/codigos-postales${consulta}`, { clave })).json());

  it('busca por comienzo del código y devuelve lugar, región y coordenadas', async () => {
    const r = await pedir('/v1/codigos-postales?pais=es&codigo=28001', { clave });
    expect(r.status).toBe(200);
    const cuerpo = esquemaRespuestaExito(esquemaDatosCodigosPostales).parse(await r.json());
    expect(cuerpo.datos).toMatchObject([{ pais: 'ES', codigo: '28001', lugar: 'Madrid', region: 'Madrid' }]);
    expect(cuerpo.datos[0]?.latitud).toBeCloseTo(40.43, 1);
    expect(cuerpo.metadatos.fuentes[0]?.nombre).toBe('GeoNames');
    const prefijo = await listar('?pais=ES&codigo=2800&campos=codigo');
    expect(prefijo.datos.map((d) => d.codigo)).toEqual(['28001', '28002', '28003', '28004', '28005', '28006', '28007', '28008', '28009']);
  });

  it('q filtra por lugar sin acentos ni mayúsculas dentro de la partición', async () => {
    const r = await listar('?pais=ES&codigo=04&q=ALMERIA&campos=codigo,lugar');
    expect(r.datos.length).toBeGreaterThan(0);
    expect(r.datos.every((d) => d.lugar?.toLowerCase().includes('almeria'))).toBe(true);
    expect((await listar('?pais=ES&codigo=04&q=zzzzzz')).datos).toEqual([]);
  });

  it('pagina, limita campos y una partición sin datos devuelve lista vacía', async () => {
    const p1 = await listar('?pais=AR&codigo=36&cantidad=5&campos=codigo,lugar');
    expect(p1.datos).toHaveLength(5);
    expect(p1.metadatos.paginacion?.hayMas).toBe(true);
    expect((await listar('?pais=AR&codigo=36&cantidad=5&pagina=2&campos=codigo,lugar')).datos[0]).not.toEqual(p1.datos[0]);
    expect((await listar('?pais=UY&codigo=11&campos=pais,codigo&cantidad=1')).datos).toMatchObject([{ pais: 'UY', codigo: expect.stringMatching(/^11/) }]);
    expect((await listar('?pais=CO&codigo=99')).datos).toEqual([]);
  });

  it('cuenta una unidad de cuota por petición', async () => {
    const antes = Number((await pedir('/v1/codigos-postales?pais=ES&codigo=28', { clave })).headers.get('X-Cuota-Restante'));
    const despues = Number((await pedir('/v1/codigos-postales?pais=ES&codigo=28', { clave })).headers.get('X-Cuota-Restante'));
    expect(despues).toBe(antes - 1);
  });

  it.each([
    '/v1/codigos-postales',
    '/v1/codigos-postales?pais=ES',
    '/v1/codigos-postales?codigo=28001',
    '/v1/codigos-postales?pais=ES&codigo=2',
    '/v1/codigos-postales?pais=GB&codigo=SW',
    '/v1/codigos-postales?pais=ES&pais=US&codigo=28',
    '/v1/codigos-postales?pais=ES&codigo=28&campos=inexistente',
    '/v1/codigos-postales?pais=ES&codigo=28&desconocido=1',
    '/v1/codigos-postales?pais=ES&codigo=28&cantidad=0',
  ])('%s → 400', async (ruta) => {
    const r = await pedir(ruta, { clave });
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ error: { codigo: 'PARAMETRO_NO_VALIDO' } });
  });
});

describe('/v1/hora', () => {
  it('devuelve hora por zona con el contrato y fuente local', async () => {
    const r = await pedir('/v1/hora?zonas=America/Havana,Europe/Madrid', { clave });
    expect(r.status).toBe(200);
    expect(r.headers.get('Content-Type')).toContain('application/json');
    expect(r.headers.get('Cache-Control')).toBe('private, no-cache');
    const cuerpo = esquemaRespuestaExito(esquemaDatosHora).parse(await r.json());
    expect(cuerpo.datos.map((d) => d.zona)).toEqual(['America/Havana', 'Europe/Madrid']);
    expect(cuerpo.metadatos.fuentes[0]?.nombre).toContain('cálculo local');
    // Confirmado por Yoenis el 18/12/2026: La Habana está en UTC−4. Si una
    // actualización de workerd cambia la base IANA, esta prueba lo detecta.
    expect(cuerpo.datos[0]?.desplazamientoUtc).toBe('-04:00');
  });

  it('campos proyecta solo datos y conserva el campo mínimo zona', async () => {
    const cuerpo = await (await pedir('/v1/hora?campos=hora', { clave })).json<{ datos: object[] }>();
    expect(Object.keys(cuerpo.datos[0] ?? {}).sort()).toEqual(['hora', 'zona']);
  });

  it('zona inexistente → 422 ZONA_NO_ADMITIDA', async () => {
    const r = await pedir('/v1/hora?zonas=Marte/Olympus', { clave });
    expect(r.status).toBe(422);
    expect(await r.json()).toMatchObject({ error: { codigo: 'ZONA_NO_ADMITIDA' } });
  });

  it('admite zonas de toda la base IANA y hasta 50 por petición', async () => {
    const zonas = ['Asia/Kolkata', 'Pacific/Auckland', 'Africa/Lagos', 'America/Argentina/Buenos_Aires', 'Australia/Lord_Howe'];
    const cuerpo = esquemaRespuestaExito(esquemaDatosHora).parse(await (await pedir(`/v1/hora?zonas=${zonas.join(',')}`, { clave })).json());
    expect(cuerpo.datos.map((d) => d.zona)).toEqual(zonas);
    expect(cuerpo.datos[4]?.desplazamientoUtc).toMatch(/^\+1[01]:[03]0$/);
  });

  it('pais devuelve todas las zonas del país; un país sin zonas → 422', async () => {
    const us = esquemaRespuestaExito(esquemaDatosHora).parse(await (await pedir('/v1/hora?pais=us&campos=nombre,pais', { clave })).json());
    expect(us.datos.length).toBeGreaterThan(20);
    expect(us.datos.every((d) => d.pais === 'US')).toBe(true);
    const cu = esquemaRespuestaExito(esquemaDatosHora).parse(await (await pedir('/v1/hora?pais=CU', { clave })).json());
    expect(cu.datos).toMatchObject([{ zona: 'America/Havana', nombre: 'La Habana', pais: 'CU', desplazamientoUtc: '-04:00' }]);
    expect((await pedir('/v1/hora?pais=ZZ', { clave })).status).toBe(422);
  });

  it('ciudad resuelve nombres en español, sin acentos y con alias; con pais desambigua', async () => {
    const zona = async (consulta: string) => {
      const r = await pedir(`/v1/hora?${consulta}`, { clave });
      return r.status === 200 ? (await r.json<{ datos: { zona: string; ciudad?: string }[] }>()).datos : r.status;
    };
    expect(await zona('ciudad=Miami')).toMatchObject([{ zona: 'America/New_York', ciudad: 'Miami' }]);
    expect(await zona('ciudad=la%20habana')).toMatchObject([{ zona: 'America/Havana' }]);
    expect(await zona('ciudad=Nueva%20York')).toMatchObject([{ zona: 'America/New_York' }]);
    expect(await zona('ciudad=bogota')).toMatchObject([{ zona: 'America/Bogota' }]);
    expect(await zona('ciudad=Cordoba&pais=ES')).toMatchObject([{ zona: 'Europe/Madrid' }]);
    expect(await zona('ciudad=Ciudadinexistente')).toBe(422);
  });

  it('/v1/hora/zonas lista y filtra con paginación, y cuenta una unidad de cuota', async () => {
    const antes = Number((await pedir('/v1/hora', { clave })).headers.get('X-Cuota-Restante'));
    const r = await pedir('/v1/hora/zonas?pais=CU', { clave });
    expect(r.status).toBe(200);
    expect(Number(r.headers.get('X-Cuota-Restante'))).toBe(antes - 1);
    const cuerpo = esquemaRespuestaExito(esquemaDatosZonasHora).parse(await r.json());
    expect(cuerpo.datos).toEqual([{ zona: 'America/Havana', nombre: 'La Habana', pais: 'CU', paisNombre: 'Cuba' }]);
    const pagina = await (await pedir('/v1/hora/zonas?cantidad=10', { clave })).json<{ datos: unknown[]; metadatos: { paginacion: { hayMas: boolean } } }>();
    expect(pagina.datos).toHaveLength(10);
    expect(pagina.metadatos.paginacion.hayMas).toBe(true);
    expect((await (await pedir('/v1/hora/zonas?q=HABANA', { clave })).json<{ datos: unknown[] }>()).datos).toHaveLength(1);
    expect((await pedir('/v1/hora/zonas?pais=ZZ', { clave })).status).toBe(422);
    expect((await pedir('/v1/hora/inexistente', { clave })).status).toBe(404);
  });

  it('T23: cambio de horario de verano (Nueva York, 8 de marzo de 2026)', () => {
    expect(horaEnZona(new Date('2026-03-08T06:30:00Z'), 'America/New_York').fechaHora).toBe('2026-03-08T01:30:00-05:00');
    expect(horaEnZona(new Date('2026-03-08T07:30:00Z'), 'America/New_York').fechaHora).toBe('2026-03-08T03:30:00-04:00');
    expect(horaEnZona(new Date('2026-12-18T12:00:00Z'), 'UTC')).toMatchObject({ desplazamientoUtc: '+00:00', diaSemana: 'viernes' });
  });
});

describe('T11: validación temprana de filtros', () => {
  it.each([
    ['/v1/hora?desconocido=1', 400, 'PARAMETRO_NO_VALIDO'],
    ['/v1/hora?zonas=UTC&zonas=UTC', 400, 'PARAMETRO_NO_VALIDO'],
    [`/v1/hora?zonas=${Array.from({ length: 51 }, (_, i) => `Zona/Z${i}`).join(',')}`, 400, 'PARAMETRO_NO_VALIDO'],
    ['/v1/hora?pais=ESP', 400, 'PARAMETRO_NO_VALIDO'],
    ['/v1/hora/zonas?zonas=UTC', 400, 'PARAMETRO_NO_VALIDO'],
    ['/v1/hora?campos=inexistente', 400, 'PARAMETRO_NO_VALIDO'],
    ['/v1/efemerides?dia=22', 400, 'PARAMETRO_NO_VALIDO'],
    ['/v1/efemerides?dia=1e1&mes=7', 400, 'PARAMETRO_NO_VALIDO'],
    ['/v1/efemerides?dia=22&mes=7&cantidad=51', 400, 'PARAMETRO_NO_VALIDO'],
    ['/v1/efemerides?dia=30&mes=2', 422, 'FECHA_NO_ADMITIDA'],
    [`/v1/hora?${Array.from({ length: 11 }, (_, i) => `p${i}=1`).join('&')}`, 400, 'CONSULTA_EXCESIVA'],
    [`/v1/hora?zonas=${'A'.repeat(2100)}`, 400, 'CONSULTA_EXCESIVA'],
  ])('%s → %i %s', async (ruta, estado, codigo) => {
    const r = await pedir(ruta, { clave });
    expect(r.status).toBe(estado);
    expect(await r.json()).toMatchObject({ error: { codigo } });
  });

  it('servicio inexistente → 404 SERVICIO_NO_ENCONTRADO', async () => {
    expect(await (await pedir('/v1/no-existe', { clave })).json()).toMatchObject({ error: { codigo: 'SERVICIO_NO_ENCONTRADO' } });
  });
});

describe('/v1/efemerides', () => {
  it('sirve el fixture marcado como datos de prueba', async () => {
    const r = await pedir('/v1/efemerides?dia=22&mes=7', { clave });
    expect(r.status).toBe(200);
    const cuerpo = esquemaRespuestaExito(esquemaDatosEfemerides).parse(await r.json());
    expect(cuerpo.metadatos.advertencias).toContain('Datos de prueba (fixture), sin validez real.');
    expect(cuerpo.metadatos.versionDatos).toBe('fixture-efemerides-07-22-v1');
  });

  it('sin tipo sirve las destacadas; cada lista sale del calendario mensual y «categoria» filtra dentro de ella', async () => {
    const elemento = (anio: number, tipo: string, categoria = 'historia') => ({ anio, tipo, titulo: `Sintético ${anio}`, descripcion: `Hecho sintético ${anio}.`, categoria });
    const { datos, segmento: _segmento, ...comun } = JSON.parse((await env.DATOS_KV.get('datos:1:efemerides:07-22')) ?? '{}') as { datos: unknown[]; segmento: string };
    const mes = [elemento(1800, 'destacadas'), elemento(1900, 'acontecimientos'), elemento(1910, 'nacimientos'), elemento(1920, 'fallecimientos'), elemento(1930, 'cuba'), elemento(1940, 'cuba', 'cultura')];
    await env.DATOS_KV.put('datos:1:efemerides:mes-07', JSON.stringify({ ...comun, segmento: 'mes-07', dias: { '22': mes } }));
    const anios = async (consulta: string) => esquemaRespuestaExito(esquemaDatosEfemerides).parse(await (await pedir(`/v1/efemerides?dia=22&mes=7${consulta}`, { clave })).json()).datos.map((e) => e.anio);

    expect(datos).toHaveLength(4);
    expect(await anios('')).toEqual([1901, 1950, 1975, 2001]); // la clave diaria vigente manda en destacadas
    expect(await anios('&tipo=destacadas')).toEqual([1901, 1950, 1975, 2001]);
    expect(await anios('&tipo=acontecimientos')).toEqual([1900]);
    expect(await anios('&tipo=nacimientos')).toEqual([1910]);
    expect(await anios('&tipo=fallecimientos')).toEqual([1920]);
    expect(await anios('&tipo=cuba')).toEqual([1930, 1940]);
    expect(await anios('&tipo=cuba&categoria=cultura')).toEqual([1940]);
    expect((await pedir('/v1/efemerides?dia=22&mes=7&tipo=otro', { clave })).status).toBe(400);
  });

  it('el 29 de febrero es una fecha admitida (sin datos aún → 503, no 422)', async () => {
    expect((await pedir('/v1/efemerides?dia=29&mes=2', { clave })).status).toBe(503);
  });

  it('filtra por categoría y pagina de forma estable', async () => {
    const filtrado = await (await pedir('/v1/efemerides?dia=22&mes=7&categoria=ciencia', { clave })).json<{ datos: { categoria: string }[] }>();
    expect(filtrado.datos.every((e) => e.categoria === 'ciencia')).toBe(true);
    const pagina2 = await (await pedir('/v1/efemerides?dia=22&mes=7&cantidad=3&pagina=2', { clave })).json<{
      datos: unknown[];
      metadatos: { paginacion: object };
    }>();
    expect(pagina2.datos).toHaveLength(1);
    expect(pagina2.metadatos.paginacion).toEqual({ pagina: 2, cantidad: 1, hayMas: false });
  });
});

describe('/v1/efemerides con enlace de origen', () => {
  it('devuelve el enlace al artículo (CC BY-SA) y permite pedirlo con campos', async () => {
    const { env } = await import('cloudflare:workers');
    const base = (await import('../../../pruebas/fixtures/efemerides/fixture-07-22.json')).default;
    const datos = [{ anio: 1901, tipo: 'destacadas', titulo: 'Teatro', descripcion: 'Ejemplo.', categoria: 'cultura', enlace: 'https://es.wikipedia.org/wiki/Teatro' }];
    await env.DATOS_KV.put('datos:1:efemerides:07-23', JSON.stringify({ ...base, segmento: '07-23', datos }));
    const r = await (await pedir('/v1/efemerides?dia=23&mes=7&campos=enlace', { clave })).json<{ datos: Record<string, unknown>[] }>();
    expect(r.datos).toEqual([{ anio: 1901, enlace: 'https://es.wikipedia.org/wiki/Teatro' }]);
  });
});

describe('/v1/efemerides con el calendario anual', () => {
  const enlace = 'https://es.wikipedia.org/wiki/Teatro';
  const elemento = (titulo: string) => ({ anio: 1901, tipo: 'destacadas', titulo, descripcion: 'Ejemplo.', categoria: 'cultura', enlace });
  const titulos = async (consulta: string) => (await (await pedir(`/v1/efemerides?${consulta}`, { clave })).json<{ datos: { titulo: string }[] }>()).datos?.map((d) => d.titulo);

  beforeAll(async () => {
    const { env } = await import('cloudflare:workers');
    const { datos: _datos, ...base } = (await import('../../../pruebas/fixtures/efemerides/fixture-07-22.json')).default;
    await env.DATOS_KV.put('datos:1:efemerides:mes-03', JSON.stringify({ ...base, segmento: 'mes-03', dias: { '05': [elemento('Del mes')], '06': [elemento('Del mes')], '07': 'corrupto' } }));
    await env.DATOS_KV.put('datos:1:efemerides:03-06', JSON.stringify({ ...base, segmento: '03-06', datos: [elemento('Del día')] }));
    await env.DATOS_KV.put('datos:1:efemerides:03-05', JSON.stringify({ ...base, segmento: '03-05', fechaCaducidad: '2020-01-01T00:00:00.000Z', datos: [elemento('Vencida')] }));
    await env.DATOS_KV.put('datos:1:efemerides:04-05', JSON.stringify({ ...base, segmento: '04-05', fechaCaducidad: '2020-01-01T00:00:00.000Z', datos: [elemento('Vencida')] }));
  });

  it('prefiere la recopilación diaria vigente y, si venció, usa el calendario', async () => {
    expect(await titulos('dia=6&mes=3')).toEqual(['Del día']);
    expect(await titulos('dia=5&mes=3')).toEqual(['Del mes']);
  });

  it('sin calendario conserva la diaria vencida; un día ausente o corrupto responde 503', async () => {
    expect(await titulos('dia=5&mes=4')).toEqual(['Vencida']);
    expect((await pedir('/v1/efemerides?dia=7&mes=3', { clave })).status).toBe(503);
    expect((await pedir('/v1/efemerides?dia=8&mes=3', { clave })).status).toBe(503);
  });
});

describe('/v1/divisas', () => {
  beforeAll(async () => {
    const { env } = await import('cloudflare:workers');
    const fixture = (await import('../../../pruebas/fixtures/divisas/fixture-internacional.json')).default;
    await env.DATOS_KV.put('datos:1:divisas:internacional', JSON.stringify(fixture));
    await activarServicio('divisas');
  });

  it('calcula tasas cruzadas desde la referencia EUR', async () => {
    const r = await pedir('/v1/divisas?mercado=internacional&base=usd&monedas=EUR,USD', { clave });
    expect(r.status).toBe(200);
    const cuerpo = await r.json<{ datos: { moneda: string; tasa: number; base: string }[]; metadatos: { advertencias: string[] } }>();
    expect(cuerpo.datos).toEqual([
      expect.objectContaining({ base: 'USD', moneda: 'EUR', tasa: 0.8 }),
      expect.objectContaining({ base: 'USD', moneda: 'USD', tasa: 1 }),
    ]);
    expect(cuerpo.metadatos.advertencias).toContain('Datos de prueba (fixture), sin validez real.');
  });

  it('moneda fuera de la fuente (UYU, CUP) → 422 MONEDA_NO_ADMITIDA', async () => {
    for (const ruta of ['/v1/divisas?mercado=internacional&monedas=UYU', '/v1/divisas?mercado=internacional&base=CUP']) {
      const r = await pedir(ruta, { clave });
      expect(r.status).toBe(422);
      expect(await r.json()).toMatchObject({ error: { codigo: 'MONEDA_NO_ADMITIDA' } });
    }
  });

  describe('mercado oficial-cuba (BCC)', () => {
    const tasas = Object.fromEntries(['USD', 'EUR', 'CAD', 'RUB', 'MXN', 'CNY', 'GBP', 'JPY', 'CHF', 'AUD', 'SEK', 'NOK', 'DKK'].map((m) => [m, { oficial: 24, publica: 120, especial: 932 }]));
    beforeAll(async () => {
      const { env } = await import('cloudflare:workers');
      const ahora = new Date().toISOString();
      const futuro = new Date(Date.now() + 36 * 3_600_000).toISOString();
      await env.DATOS_KV.put(
        'datos:1:divisas:oficial-cuba',
        JSON.stringify({
          version: 1, servicio: 'divisas', segmento: 'oficial-cuba', versionDatos: 'divisas-prueba-cuba', fechaActualizacion: ahora, fechaCaducidad: futuro, fechaLimite: futuro, esFixture: false,
          fuentes: [{ nombre: 'Banco Central de Cuba', enlace: 'https://www.bc.gob.cu/tasas-de-cambio', atribucion: 'Banco Central de Cuba' }],
          datos: { fecha: ahora.slice(0, 10), tasas: { ...tasas, CHF: { oficial: 24 } } },
        }),
      );
    });
    type Cuerpo = { datos: { base: string; moneda: string; tasa: number; tipo: string; mercado: string }[]; metadatos: { fuentes: { atribucion: string }[]; advertencias?: string[] } };

    it('devuelve las tres tasas por moneda en CUP por unidad, con crédito al BCC', async () => {
      const r = await pedir('/v1/divisas?mercado=oficial-cuba&base=usd', { clave });
      expect(r.status).toBe(200);
      const cuerpo = await r.json<Cuerpo>();
      expect(cuerpo.datos.map((d) => [d.base, d.moneda, d.tipo, d.tasa])).toEqual([['USD', 'CUP', 'oficial', 24], ['USD', 'CUP', 'publica', 120], ['USD', 'CUP', 'especial', 932]]);
      expect(cuerpo.datos.every((d) => d.mercado === 'oficial-cuba')).toBe(true);
      expect(cuerpo.metadatos.fuentes[0]?.atribucion).toBe('Banco Central de Cuba');
    });

    it('sin base devuelve las 13 monedas; tipo filtra; una tasa ausente se omite', async () => {
      const todas = await (await pedir('/v1/divisas?mercado=oficial-cuba&tipo=especial', { clave })).json<Cuerpo>();
      expect(todas.datos).toHaveLength(12); // CHF no trae tasa especial
      const chf = await (await pedir('/v1/divisas?mercado=oficial-cuba&base=CHF', { clave })).json<Cuerpo>();
      expect(chf.datos.map((d) => d.tipo)).toEqual(['oficial']);
    });

    it('monedas distintas de CUP y bases que el BCC no publica → 422', async () => {
      for (const ruta of ['/v1/divisas?mercado=oficial-cuba&monedas=USD', '/v1/divisas?mercado=oficial-cuba&base=UYU']) {
        const r = await pedir(ruta, { clave });
        expect(r.status).toBe(422);
        expect(await r.json()).toMatchObject({ error: { codigo: 'MONEDA_NO_ADMITIDA' } });
      }
      expect((await pedir('/v1/divisas?mercado=oficial-cuba&monedas=CUP&base=EUR', { clave })).status).toBe(200);
    });
  });

  it('sin mercado y sin informal disponible devuelve el oficial con un aviso, no un error', async () => {
    const { env } = await import('cloudflare:workers');
    await env.DATOS_KV.delete('datos:1:divisas:informal-cuba');
    const r = await pedir('/v1/divisas', { clave });
    expect(r.status).toBe(200);
    const cuerpo = await r.json<{ datos: { mercado: string }[]; metadatos: { advertencias?: string[] } }>();
    expect(cuerpo.datos).toHaveLength(37); // 12×3 + CHF solo trae la tasa oficial en el fixture
    expect(cuerpo.datos.every((d) => d.mercado === 'oficial-cuba')).toBe(true);
    expect(cuerpo.metadatos.advertencias?.join(' ')).toContain('informal-cuba no está disponible');
    expect((await pedir('/v1/divisas?base=USD&tipo=publica', { clave })).status).toBe(200);
  });

  it('un mercado que no existe → 400', async () => {
    expect((await pedir('/v1/divisas?mercado=informal', { clave })).status).toBe(400);
  });

  describe('mercado informal-cuba (CiberCuba)', () => {
    type Informal = { datos: { base: string; moneda: string; tasa: number; fecha: string; tipo: string; mercado: string }[]; metadatos: { fuentes: { nombre: string; enlace: string }[]; advertencias?: string[]; desactualizado: boolean } };
    const guardar = async (horasAtras: number) => {
      const { env } = await import('cloudflare:workers');
      const actualizada = new Date(Date.now() - horasAtras * 3_600_000);
      await env.DATOS_KV.put(
        'datos:1:divisas:informal-cuba',
        JSON.stringify({
          version: 1, servicio: 'divisas', segmento: 'informal-cuba', versionDatos: 'divisas-prueba-informal', fechaActualizacion: actualizada.toISOString(),
          fechaCaducidad: new Date(actualizada.getTime() + 24 * 3_600_000).toISOString(), fechaLimite: new Date(actualizada.getTime() + 120 * 3_600_000).toISOString(), esFixture: false,
          fuentes: [{ nombre: 'CiberCuba · tasa de cambio', enlace: 'https://www.cibercuba.com/tags/cambio-moneda', atribucion: 'CiberCuba' }],
          datos: { fecha: actualizada.toISOString().slice(0, 10), tasas: { USD: 968, EUR: 1011, MLC: 567 } },
        }),
      );
    };

    it('con mercado=informal-cuba devuelve USD, EUR y MLC en CUP con su fecha, el tipo informal, el crédito y el aviso de que no es oficial', async () => {
      await guardar(1);
      const r = await pedir('/v1/divisas?mercado=informal-cuba', { clave });
      expect(r.status).toBe(200);
      const cuerpo = await r.json<Informal>();
      expect(cuerpo.datos.map((d) => [d.base, d.moneda, d.tasa, d.tipo, d.mercado])).toEqual([
        ['USD', 'CUP', 968, 'informal', 'informal-cuba'], ['EUR', 'CUP', 1011, 'informal', 'informal-cuba'], ['MLC', 'CUP', 567, 'informal', 'informal-cuba'],
      ]);
      expect(cuerpo.datos[0]?.fecha).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(cuerpo.metadatos.fuentes[0]).toMatchObject({ nombre: 'CiberCuba · tasa de cambio', enlace: 'https://www.cibercuba.com/tags/cambio-moneda' });
      expect(cuerpo.metadatos.advertencias?.join(' ')).toContain('no es una tasa oficial');
      expect(cuerpo.metadatos.desactualizado).toBe(false);
    });

    it('MLC solo existe en este mercado; la base elige una moneda; las demás combinaciones → error', async () => {
      await guardar(1);
      const mlc = await (await pedir('/v1/divisas?mercado=informal-cuba&base=mlc', { clave })).json<Informal>();
      expect(mlc.datos.map((d) => d.tasa)).toEqual([567]);
      for (const ruta of ['/v1/divisas?mercado=informal-cuba&base=CAD', '/v1/divisas?mercado=oficial-cuba&base=MLC', '/v1/divisas?mercado=informal-cuba&monedas=USD']) {
        expect((await pedir(ruta, { clave })).status).toBe(422);
      }
      expect((await pedir('/v1/divisas?mercado=oficial-cuba&tipo=informal', { clave })).status).toBe(400);
      expect((await pedir('/v1/divisas?mercado=informal-cuba&tipo=oficial', { clave })).status).toBe(400);
    });

    it('con la fuente vigente caducada la respuesta se marca como desactualizada; pasado el límite deja de servirse', async () => {
      await guardar(30);
      const vieja = await (await pedir('/v1/divisas?mercado=informal-cuba', { clave })).json<Informal>();
      expect(vieja.metadatos.desactualizado).toBe(true);
      await guardar(130);
      expect((await pedir('/v1/divisas?mercado=informal-cuba', { clave })).status).toBe(503);
    });

    it('sin parámetros devuelve juntas las tasas oficiales e informales, cada fila con su mercado y tipo, y los créditos de ambas fuentes', async () => {
      await guardar(1);
      const r = await pedir('/v1/divisas', { clave });
      expect(r.status).toBe(200);
      const cuerpo = await r.json<Informal>();
      expect(cuerpo.datos).toHaveLength(37 + 3);
      const de = (mercado: string) => cuerpo.datos.filter((d) => d.mercado === mercado);
      expect([...new Set(cuerpo.datos.map((d) => d.mercado))].sort()).toEqual(['informal-cuba', 'oficial-cuba']);
      expect(de('informal-cuba').every((d) => d.tipo === 'informal')).toBe(true);
      expect(de('oficial-cuba').every((d) => d.tipo !== 'informal')).toBe(true);
      expect(cuerpo.metadatos.fuentes.map((f) => f.nombre).sort()).toEqual(['Banco Central de Cuba', 'CiberCuba · tasa de cambio']);
      expect(cuerpo.metadatos.advertencias?.join(' ')).toContain('no es una tasa oficial');
      expect(cuerpo.metadatos.desactualizado).toBe(false);
    });

    it('base y tipo filtran en todos los mercados: base=USD trae las filas oficiales e informal; tipo=informal solo las informales', async () => {
      await guardar(1);
      const usd = await (await pedir('/v1/divisas?base=USD', { clave })).json<Informal>();
      expect(usd.datos.map((d) => [d.mercado, d.tipo])).toEqual([['oficial-cuba', 'oficial'], ['oficial-cuba', 'publica'], ['oficial-cuba', 'especial'], ['informal-cuba', 'informal']]);
      const informal = await (await pedir('/v1/divisas?tipo=informal', { clave })).json<Informal>();
      expect(informal.datos.every((d) => d.mercado === 'informal-cuba')).toBe(true);
      const mlc = await (await pedir('/v1/divisas?base=MLC', { clave })).json<Informal>();
      expect(mlc.datos.map((d) => d.mercado)).toEqual(['informal-cuba']);
      expect((await pedir('/v1/divisas?base=CAD&tipo=informal', { clave })).status).toBe(422);
      expect(usd.datos.some((d) => d.mercado === 'internacional')).toBe(false); // el internacional solo responde si se pide expresamente
    });

    it('la frescura es de cada mercado: un informal caducado no marca como desactualizado al oficial y lo dice con su fecha', async () => {
      await guardar(30);
      const cuerpo = await (await pedir('/v1/divisas', { clave })).json<Informal>();
      expect(cuerpo.metadatos.desactualizado).toBe(false);
      expect(cuerpo.metadatos.advertencias?.join(' ')).toMatch(/informal-cuba: datos desactualizados; última actualización de la fuente \d{4}-/);
      expect(cuerpo.datos).toHaveLength(40);
    });

    it('cambia el ETag cuando cambia cualquier mercado', async () => {
      await guardar(1);
      const a = (await pedir('/v1/divisas', { clave })).headers.get('ETag');
      const { env } = await import('cloudflare:workers');
      const previa = JSON.parse((await env.DATOS_KV.get('datos:1:divisas:informal-cuba')) as string);
      await env.DATOS_KV.put('datos:1:divisas:informal-cuba', JSON.stringify({ ...previa, versionDatos: 'otra', datos: { ...previa.datos, tasas: { ...previa.datos.tasas, USD: 970 } } }));
      expect((await pedir('/v1/divisas', { clave })).headers.get('ETag')).not.toBe(a);
    });
  });
});
