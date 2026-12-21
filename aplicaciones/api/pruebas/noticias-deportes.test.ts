import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';
import { esquemaDatosNoticiasDeportes, type InstantaneaNoticias, type Noticia } from '@maninhood/contratos';
import { activarServicio, appCon, crearAplicacion, pedir } from './ayudantes.js';

// Titulares SINTÉTICOS («Ejemplo»): existen solo para probar el contrato y el filtro por deporte.
const AHORA = new Date('2026-12-21T18:00:00Z');
const app = appCon({ reloj: { ahora: () => AHORA } });
const hace = (horas: number) => new Date(AHORA.getTime() - horas * 3_600_000).toISOString().replace('.000Z', 'Z');

const noticia = (id: string, titulo: string, extra: Partial<Noticia> = {}): Noticia => ({
  id: id.padEnd(16, '0'),
  titulo,
  resumen: null,
  enlace: `https://fuente.example/${id}`,
  fuente: { id: 'fuente-a', nombre: 'Fuente A', enlace: 'https://fuente.example/' },
  fechaPublicacion: hace(2),
  categorias: ['deportes'],
  etiquetas: [],
  idioma: 'es',
  imagen: null,
  ...extra,
});
const NOTICIAS: Noticia[] = [
  noticia('a1', 'Ejemplo: final de la Serie Nacional'),
  noticia('a2', 'Ejemplo: el Champions League de Ejemplo FC', { fuente: { id: 'fuente-b', nombre: 'Fuente B', enlace: 'https://otra.example/' } }),
  noticia('a3', 'Ejemplo: récord en los 100 metros', { fechaPublicacion: hace(30) }),
  noticia('a4', 'Ejemplo: algo sin deporte conocido'),
];
const instantanea = (datos: Noticia[], cambios: Partial<InstantaneaNoticias> = {}): InstantaneaNoticias => ({
  version: 1,
  servicio: 'noticias',
  segmento: 'deportes',
  versionDatos: 'noticias-prueba',
  fechaActualizacion: hace(1),
  fechaCaducidad: new Date(AHORA.getTime() + 5 * 3_600_000).toISOString(),
  fechaLimite: new Date(AHORA.getTime() + 23 * 3_600_000).toISOString(),
  esFixture: false,
  fuentes: [{ nombre: 'Fuente A', enlace: 'https://fuente.example/', atribucion: 'Titulares y enlaces de Fuente A' }],
  datos,
  ...cambios,
});
const guardar = (i: InstantaneaNoticias) => env.DATOS_KV.put('datos:1:noticias:deportes', JSON.stringify(i));

interface Cuerpo {
  datos: { id: string; deporte?: string; fuente?: { id: string }; frescura?: number }[];
  metadatos: { desactualizado: boolean; paginacion: { hayMas: boolean } };
}
let clave = '';
const consultar = (consulta = '') => pedir(`/v1/noticias-deportes${consulta}`, { clave, aplicacion: app });
const cuerpo = async (consulta = '') => (await consultar(consulta)).json<Cuerpo>();

beforeAll(async () => {
  ({ clave } = await crearAplicacion({ limiteDiario: 5000, limiteMinuto: 1000, servicios: ['noticias-deportes'] }));
});

describe('/v1/noticias-deportes', () => {
  it('nace en pruebas (404); luego sin edición responde 503', async () => {
    await env.DATOS_KV.delete('datos:1:noticias:deportes');
    expect((await consultar()).status).toBe(404);
    await activarServicio('noticias-deportes');
    expect((await consultar()).status).toBe(503);
  });

  it('sirve la categoría deportes de la edición de noticias con el deporte de cada titular y su fuente', async () => {
    await guardar(instantanea(NOTICIAS));
    const r = await cuerpo();
    expect(esquemaDatosNoticiasDeportes.safeParse(r.datos).success).toBe(true);
    expect(r.datos.map((d) => [d.id.slice(0, 2), d.deporte])).toEqual([['a1', 'beisbol'], ['a2', 'futbol'], ['a3', 'atletismo'], ['a4', 'otros']]);
    expect(r.datos[1]?.fuente?.id).toBe('fuente-b');
    expect(r.datos[0]?.frescura).toBeGreaterThan(0.8);
  });

  it('filtra por deporte, fuente, texto y fecha', async () => {
    expect((await cuerpo('?deporte=beisbol')).datos.map((d) => d.id.slice(0, 2))).toEqual(['a1']);
    expect((await cuerpo('?deporte=otros')).datos.map((d) => d.id.slice(0, 2))).toEqual(['a4']);
    expect((await cuerpo('?deporte=boxeo')).datos).toEqual([]);
    expect((await cuerpo('?fuente=fuente-b')).datos.map((d) => d.id.slice(0, 2))).toEqual(['a2']);
    expect((await cuerpo('?q=METROS')).datos.map((d) => d.id.slice(0, 2))).toEqual(['a3']);
    expect((await cuerpo('?fecha=2026-12-20')).datos.map((d) => d.id.slice(0, 2))).toEqual(['a3']);
  });

  it('pagina y proyecta campos', async () => {
    const r = await cuerpo('?cantidad=1&campos=titulo,deporte');
    expect(r.datos).toHaveLength(1);
    expect(Object.keys(r.datos[0] ?? {}).sort()).toEqual(['deporte', 'enlace', 'id', 'titulo']);
    expect(r.metadatos.paginacion.hayMas).toBe(true);
  });

  it('rechaza deportes desconocidos y parámetros ajenos (categoria no existe aquí)', async () => {
    expect((await consultar('?deporte=ajedrez')).status).toBe(400);
    expect((await consultar('?categoria=cuba')).status).toBe(400);
  });

  it('pasada la vigencia se sirve marcada como desactualizada y pasado el límite deja de servirse', async () => {
    await guardar(instantanea(NOTICIAS, { fechaCaducidad: hace(1) }));
    expect((await cuerpo()).metadatos.desactualizado).toBe(true);
    await guardar(instantanea(NOTICIAS, { fechaCaducidad: hace(2), fechaLimite: hace(1) }));
    expect((await consultar()).status).toBe(503);
  });
});
