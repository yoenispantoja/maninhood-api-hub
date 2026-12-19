import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import app from '../src/index.js';
import { crearApp } from '../src/aplicacion.js';
import { instantaneasKv } from '../src/almacenamiento/instantaneas-kv.js';
import type { ClienteRecolector, Dependencias } from '../src/dependencias.js';
import { registroD1 } from '../src/seguridad/registro-d1.js';
import { generarClave, hashClave, prefijoVisible, type TipoClave } from '../src/seguridad/claves.js';
import ciudadesCU from '../../../pruebas/fixtures/ciudades/CU.json';
import ciudadesES from '../../../pruebas/fixtures/ciudades/ES.json';
import ciudadesUS from '../../../pruebas/fixtures/ciudades/US.json';
import indiceCiudades from '../../../pruebas/fixtures/ciudades/indice-100k.json';
import particionesCodigosPostales from '../../../pruebas/fixtures/codigos-postales/particiones.json';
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

/** Cambia el ciclo de la ficha directamente en D1 (las pruebas del motor usan la API de administración). */
export async function activarServicio(servicio: string, ciclo = 'publicado') {
  await env.REGISTRO_D1.prepare('UPDATE fichas_servicio SET ciclo = ? WHERE id = ?').bind(ciclo, servicio).run();
}

export const SECRETO_ADMIN_PRUEBAS = 'secreto-admin-solo-para-pruebas-0123456789';
export const ORIGEN_PORTAL = 'http://localhost:4200';

/** Recolector simulado: registra las acciones pedidas y responde lo indicado. */
export function recolectorFalso(respuesta: unknown = { exito: true, datos: {} }) {
  const llamadas: { accion: string; cuerpo: Record<string, unknown> }[] = [];
  const cliente: ClienteRecolector = {
    async ejecutar(accion, cuerpo) {
      llamadas.push({ accion, cuerpo });
      return { estado: 200, cuerpo: respuesta };
    },
  };
  return { cliente, llamadas };
}

/** App con las dependencias reales de pruebas y los cambios indicados. */
export function appCon(cambios: Partial<Dependencias> = {}) {
  return crearApp((e) => ({
    registro: registroD1(e.REGISTRO_D1),
    gobernador: e.CUOTAS_DO.getByName('central'),
    limitadorAdmin: e.CUOTAS_DO.getByName('admin-pruebas'),
    instantaneas: instantaneasKv(e.DATOS_KV),
    reloj: { ahora: () => new Date() },
    secretoClaves: e.SECRETO_CLAVES,
    limiteGlobalDiario: 5000,
    recolector: recolectorFalso().cliente,
    secretoAdmin: SECRETO_ADMIN_PRUEBAS,
    origenesAdmin: [ORIGEN_PORTAL],
    ...cambios,
  }));
}

export async function guardarEfemerides(cambios: Record<string, unknown> = {}) {
  await env.DATOS_KV.put('datos:1:efemerides:07-22', JSON.stringify({ ...fixtureEfemerides, ...cambios }));
}

/** Ejecuta la app en el mismo isolate que la prueba (permite espiar fetch). */
export async function pedir(
  ruta: string,
  { clave, origen, cabeceras = {}, metodo = 'GET', aplicacion = app, cuerpo }: { clave?: string; origen?: string; cabeceras?: Record<string, string>; metodo?: string; aplicacion?: { fetch: typeof app.fetch }; cuerpo?: string } = {},
) {
  const headers = new Headers(cabeceras);
  if (clave) headers.set('X-API-Key', clave);
  if (origen) headers.set('Origin', origen);
  const ctx = createExecutionContext();
  const respuesta = await aplicacion.fetch(new Request(`http://local.test${ruta}`, { method: metodo, headers, ...(cuerpo !== undefined && { body: cuerpo }) }), env, ctx);
  await waitOnExecutionContext(ctx);
  return respuesta;
}

/** Siembra el KV con ciudades reales de GeoNames recortadas (CU, ES, US) y el índice de ≥ 100 000 hab. */
export async function guardarCiudades() {
  const claves: Record<string, unknown> = { CU: ciudadesCU, ES: ciudadesES, US: ciudadesUS, 'indice-100k': indiceCiudades };
  await Promise.all(Object.entries(claves).map(([k, v]) => env.DATOS_KV.put(`datos:1:ciudades:${k}`, JSON.stringify(v))));
}

/** Siembra el KV con particiones reales de códigos postales de GeoNames recortadas (ES 28 y 04, AR 36, US 33, UY 11). */
export async function guardarCodigosPostales() {
  await Promise.all(
    Object.entries(particionesCodigosPostales).map(([k, v]) => env.DATOS_KV.put(`datos:1:codigos-postales:${k.replace('-', ':')}`, JSON.stringify(v))),
  );
}
