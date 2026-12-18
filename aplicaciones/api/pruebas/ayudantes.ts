import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import app from '../src/index.js';
import { generarClave, hashClave, prefijoVisible, type TipoClave } from '../src/seguridad/claves.js';
import fixtureEfemerides from '../../../pruebas/fixtures/efemerides/fixture-07-22.json';

export const ORIGEN_OK = 'https://cliente.example';

interface OpcionesAplicacion {
  tipo?: TipoClave;
  servicios?: string[];
  origenes?: string[];
  limiteDiario?: number;
  limiteMinuto?: number;
  limitePublico?: number;
  expiraEn?: string;
}

/** Crea usuario, plan, aplicación y una clave de prueba. Devuelve la clave en claro. */
export async function crearAplicacion(opciones: OpcionesAplicacion = {}) {
  const id = crypto.randomUUID();
  const tipo = opciones.tipo ?? 'privada';
  const clave = generarClave(tipo);
  const ahora = new Date().toISOString();
  const db = env.REGISTRO_D1;
  await db.batch([
    db.prepare("INSERT INTO usuarios VALUES (?1, ?2, 'activo', 'consumidor', ?3)").bind(`u-${id}`, `${id}@prueba.example`, ahora),
    db
      .prepare('INSERT INTO planes (id, nombre, limite_diario, limite_minuto, limite_publico_diario, max_aplicaciones) VALUES (?1, ?1, ?2, ?3, ?4, 1)')
      .bind(`p-${id}`, opciones.limiteDiario ?? 200, opciones.limiteMinuto ?? 100, opciones.limitePublico ?? 100),
    db.prepare("INSERT INTO aplicaciones VALUES (?1, ?2, 'prueba', 'activa', ?3, ?4)").bind(`a-${id}`, `u-${id}`, `p-${id}`, ahora),
    db
      .prepare("INSERT INTO claves_api (id, aplicacion_id, prefijo_visible, hash, tipo, estado, expira_en, creada_en) VALUES (?1, ?2, ?3, ?4, ?5, 'activa', ?6, ?7)")
      .bind(`c-${id}`, `a-${id}`, prefijoVisible(clave), await hashClave(clave, env.SECRETO_CLAVES), tipo, opciones.expiraEn ?? null, ahora),
    ...(opciones.servicios ?? ['hora', 'efemerides', 'divisas']).map((s) => db.prepare('INSERT INTO permisos_clave VALUES (?, ?)').bind(`c-${id}`, s)),
    ...(opciones.origenes ?? []).map((o) => db.prepare('INSERT INTO dominios_clave VALUES (?, ?)').bind(`c-${id}`, o)),
  ]);
  return { clave, claveId: `c-${id}`, aplicacionId: `a-${id}` };
}

export async function activarServicio(servicio: string, estado = 'activo') {
  await env.REGISTRO_D1.prepare('UPDATE servicios SET estado = ? WHERE id = ?').bind(estado, servicio).run();
}

export async function guardarEfemerides(cambios: Record<string, unknown> = {}) {
  await env.DATOS_KV.put('datos:1:efemerides:07-22', JSON.stringify({ ...fixtureEfemerides, ...cambios }));
}

/** Ejecuta la app en el mismo isolate que la prueba (permite espiar fetch). */
export async function pedir(
  ruta: string,
  { clave, origen, cabeceras = {}, metodo = 'GET', aplicacion = app }: { clave?: string; origen?: string; cabeceras?: Record<string, string>; metodo?: string; aplicacion?: { fetch: typeof app.fetch } } = {},
) {
  const headers = new Headers(cabeceras);
  if (clave) headers.set('X-API-Key', clave);
  if (origen) headers.set('Origin', origen);
  const ctx = createExecutionContext();
  const respuesta = await aplicacion.fetch(new Request(`http://local.test${ruta}`, { method: metodo, headers }), env, ctx);
  await waitOnExecutionContext(ctx);
  return respuesta;
}
