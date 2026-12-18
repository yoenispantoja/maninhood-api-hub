import { env } from 'cloudflare:workers';
import { esquemaInstantaneaDivisas } from '@maninhood/contratos';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ejecutarCiclo, type EntornoCiclo } from '../src/ciclo.js';
import { ErrorRed } from '../src/red.js';
import { tareas } from '../src/tareas.js';
import type { Tarea } from '../src/tipos.js';

const [tareaDivisas] = tareas as [Tarea<{ fecha: string; tasasEur: Record<string, number> }>];
const CLAVE = 'datos:1:divisas:internacional';
const sinEspera = () => Promise.resolve();
let reloj = Date.parse('2026-12-18T17:00:00Z');
const siguiente = () => new Date((reloj += 5 * 3600_000)); // siempre «le toca»

const entorno = (cambios: Partial<EntornoCiclo> = {}): EntornoCiclo => ({ ...env, RECOLECCION_HABILITADA: 'true', ...cambios });
const conAdaptador = (obtener: () => Promise<unknown>) => ({ ...tareaDivisas, adaptador: { ...tareaDivisas.adaptador, obtener } });

beforeEach(async () => {
  await env.DATOS_KV.delete(CLAVE);
  await env.REGISTRO_D1.exec('DELETE FROM ejecuciones; DELETE FROM incidencias;');
});

describe('ciclo de recolección', () => {
  it('publica una instantánea válida según el contrato y marcada como fixture', async () => {
    const [r] = await ejecutarCiclo(entorno(), siguiente(), tareas, sinEspera);
    expect(r?.resultado).toBe('publicada');
    const instantanea = esquemaInstantaneaDivisas.parse(await env.DATOS_KV.get(CLAVE, 'json'));
    expect(instantanea.esFixture).toBe(true);
    expect(instantanea.datos.tasasEur.EUR).toBe(1);
  });

  it('sin cambios no escribe en KV', async () => {
    await ejecutarCiclo(entorno(), siguiente(), tareas, sinEspera);
    const espia = vi.spyOn(env.DATOS_KV, 'put');
    const [r] = await ejecutarCiclo(entorno(), siguiente(), tareas, sinEspera);
    expect(r?.resultado).toBe('sin_cambios');
    expect(espia).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('T07: proveedor caído o JSON inválido → conserva el último válido e incidencia', async () => {
    await ejecutarCiclo(entorno(), siguiente(), tareas, sinEspera);
    const previa = await env.DATOS_KV.get(CLAVE);
    for (const obtener of [() => Promise.reject(new ErrorRed('HTTP 503', true)), () => Promise.resolve({ base: 'EUR', rates: 'basura' })]) {
      const [r] = await ejecutarCiclo(entorno(), siguiente(), [conAdaptador(obtener)], sinEspera);
      expect(r?.resultado).toBe('error');
      expect(await env.DATOS_KV.get(CLAVE)).toBe(previa);
    }
    const fila = await env.REGISTRO_D1.prepare('SELECT COUNT(*) AS total FROM incidencias').first<{ total: number }>();
    expect(fila?.total).toBe(2);
  });

  it('T15: al cambiar la versión guarda respaldo de la anterior y publica completa', async () => {
    await ejecutarCiclo(entorno(), siguiente(), tareas, sinEspera);
    const anterior = await env.DATOS_KV.get(CLAVE);
    const nueva = conAdaptador(async () => ({ base: 'EUR', date: '2026-12-19', rates: { USD: 2 } }));
    await ejecutarCiclo(entorno(), siguiente(), [nueva], sinEspera);
    expect(await env.DATOS_KV.get('respaldo:1:divisas:internacional')).toBe(anterior);
    const publicada = esquemaInstantaneaDivisas.parse(await env.DATOS_KV.get(CLAVE, 'json'));
    expect(publicada.datos).toEqual({ fecha: '2026-12-19', tasasEur: { USD: 2, EUR: 1 } });
  });

  it('T16: ejecución solapada → se omite; una abierta caducada se libera', async () => {
    const ahora = siguiente();
    await env.REGISTRO_D1.prepare("INSERT INTO ejecuciones (id, servicio_id, inicio) VALUES ('abierta', 'divisas', ?)").bind(ahora.toISOString()).run();
    expect((await ejecutarCiclo(entorno(), ahora, tareas, sinEspera))[0]?.motivo).toBe('ejecución solapada');
    const [r] = await ejecutarCiclo(entorno(), new Date(ahora.getTime() + 3600_000), tareas, sinEspera);
    expect(r?.resultado).toBe('publicada');
  });

  it('T16: reintentos acotados y Retry-After excesivo no bloquea el ciclo', async () => {
    let intentos = 0;
    const fallando = conAdaptador(() => {
      intentos++;
      return Promise.reject(new ErrorRed('HTTP 503', true));
    });
    await ejecutarCiclo(entorno(), siguiente(), [fallando], sinEspera);
    expect(intentos).toBe(3);

    intentos = 0;
    const esperas: number[] = [];
    const pideEsperar = conAdaptador(() => {
      intentos++;
      return Promise.reject(new ErrorRed('HTTP 429', true, 3600));
    });
    await ejecutarCiclo(entorno(), siguiente(), [pideEsperar], async (ms) => void esperas.push(ms));
    expect(intentos).toBe(1);
    expect(esperas).toEqual([]);
  });

  it('T29: fuente con licencia pendiente nunca publica', async () => {
    const [r] = await ejecutarCiclo(entorno(), siguiente(), [{ ...tareaDivisas, licencia: 'pendiente' }], sinEspera);
    expect(r?.motivo).toBe('licencia pendiente');
    expect(await env.DATOS_KV.get(CLAVE)).toBeNull();
  });

  it('los fixtures nunca se publican fuera de MODO local', async () => {
    const [r] = await ejecutarCiclo(entorno({ MODO: 'produccion' }), siguiente(), tareas, sinEspera);
    expect(r?.motivo).toBe('fixture fuera de local');
  });

  it('interruptor global apagado → no hace nada', async () => {
    const [r] = await ejecutarCiclo(entorno({ RECOLECCION_HABILITADA: 'false' }), siguiente(), tareas, sinEspera);
    expect(r?.motivo).toBe('interruptor global');
    expect(await env.DATOS_KV.get(CLAVE)).toBeNull();
  });

  it('presupuesto diario agotado → no ejecuta y deja incidencia', async () => {
    const [r] = await ejecutarCiclo(entorno({ MAXIMO_ESCRITURAS_DIA: '1' }), siguiente(), tareas, sinEspera);
    expect(r?.motivo).toBe('presupuesto agotado');
  });

  it('no repite antes de su intervalo', async () => {
    const ahora = siguiente();
    await ejecutarCiclo(entorno(), ahora, tareas, sinEspera);
    const [r] = await ejecutarCiclo(entorno(), new Date(ahora.getTime() + 60_000), tareas, sinEspera);
    expect(r?.motivo).toBe('no le toca');
  });
});
