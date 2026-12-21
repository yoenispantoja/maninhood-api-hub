import { Hono, type Context } from 'hono';
import { parametrosComunes, patronIdServicio, type Metadatos } from '@maninhood/contratos';
import { responderError } from '../errores.js';
import { calcularEtag, coincideEtag, proyectar } from '../respuesta.js';
import { hashClave, tipoDeClave } from '../seguridad/claves.js';
import { implementaciones } from '../servicios/catalogo.js';
import { esError } from '../servicios/tipos.js';
import type { ResultadoReserva } from '../dependencias.js';
import type { Entorno } from '../tipos.js';

const MAX_URL = 2048;
const MAX_PARAMETROS = 10;
const CABECERAS_EXPUESTAS = 'ETag, Retry-After, X-Id-Peticion, X-Cuota-Limite, X-Cuota-Restante, X-Cuota-Reinicio';

function cabecerasCuota(c: Context<Entorno>, reserva: ResultadoReserva) {
  c.header('X-Cuota-Limite', String(reserva.limite));
  c.header('X-Cuota-Restante', String(reserva.restante));
  c.header('X-Cuota-Reinicio', String(reserva.reinicio));
}

/**
 * GET /v1/{servicio}. El orden es deliberado (05-DATOS-Y-CACHE): validar forma
 * → credencial → permisos/origen → parámetros → reservar cuota → leer datos.
 * Ningún dato se lee si algún control falla o no está disponible (fail-closed).
 */
export const rutaDatos = new Hono<Entorno>();

// Preflight CORS: sin clave no hay contexto, así que solo se responde a orígenes
// que alguna clave pública activa tenga registrados. Nunca se refleja cualquier origen.
rutaDatos.options('/:servicio/:recurso?', async (c) => {
  const origen = c.req.header('Origin');
  c.header('Vary', 'Origin');
  if (!origen || !patronIdServicio.test(c.req.param('servicio'))) return c.body(null, 403);
  try {
    if (!(await c.var.deps.registro.origenRegistrado(origen))) return c.body(null, 403);
  } catch {
    return c.body(null, 503);
  }
  c.header('Access-Control-Allow-Origin', origen);
  c.header('Access-Control-Allow-Methods', 'GET');
  c.header('Access-Control-Allow-Headers', 'X-API-Key, If-None-Match');
  c.header('Access-Control-Max-Age', '600');
  return c.body(null, 204);
});

async function atender(c: Context<Entorno>, slug: string, recurso?: string) {
  const noEncontrado = () => responderError(c, 404, 'SERVICIO_NO_ENCONTRADO', 'El servicio solicitado no existe.');
  if (!patronIdServicio.test(slug)) return noEncontrado();
  const error = (estado: Parameters<typeof responderError>[1], codigo: Parameters<typeof responderError>[2], mensaje: string) =>
    responderError(c, estado, codigo, mensaje, slug);

  // 1. Forma de la petición: límites baratos antes de cualquier consulta.
  const url = new URL(c.req.url);
  const pares = [...url.searchParams];
  if (c.req.url.length > MAX_URL || pares.length > MAX_PARAMETROS) {
    return error(400, 'CONSULTA_EXCESIVA', 'La consulta es demasiado larga o tiene demasiados parámetros.');
  }

  // 2. Credencial. Mensaje genérico: no revela si la clave existe, caducó o fue revocada.
  const { deps } = c.var;
  const clave = c.req.header('X-API-Key') ?? '';
  const claveNoValida = () => error(401, 'CLAVE_NO_VALIDA', 'Falta la clave de API o no es válida.');
  if (!tipoDeClave(clave)) return claveNoValida();
  if (!deps.secretoClaves) return error(503, 'CONTROL_NO_DISPONIBLE', 'El control de acceso no está disponible.');
  const origen = c.req.header('Origin') ?? null;
  let autorizacion;
  try {
    autorizacion = await deps.registro.autorizar(await hashClave(clave, deps.secretoClaves), slug, origen);
  } catch (causa) {
    console.error('Registro de credenciales no disponible', { idPeticion: c.var.idPeticion, causa });
    return error(503, 'CONTROL_NO_DISPONIBLE', 'El control de acceso no está disponible.');
  }
  const ahora = deps.reloj.ahora();
  const caducada = autorizacion?.expiraEn != null && Date.parse(autorizacion.expiraEn) <= ahora.getTime();
  if (!autorizacion || !autorizacion.claveActiva || !autorizacion.aplicacionActiva || caducada) return claveNoValida();

  // La ficha decide si el servicio existe para el público: en borrador o en
  // pruebas no se anuncia (404); pausado responde 503 tras validar parámetros.
  const { ficha } = autorizacion;
  const base = ficha ? implementaciones.get(ficha.contrato) : undefined;
  // Subrecurso (p. ej. /v1/hora/zonas): mismo ciclo de vida y cuota que su servicio.
  const servicio = recurso ? base?.subrecursos?.[recurso] : base;
  if (!ficha || !servicio || ficha.ciclo === 'borrador' || ficha.ciclo === 'en_pruebas') return noEncontrado();

  // 3. Permisos y origen. Las claves públicas exigen un Origin registrado; con él
  // se habilita CORS solo para ese origen. Las privadas no reciben CORS: no son para navegador.
  if (!autorizacion.servicioPermitido) return error(403, 'SERVICIO_NO_AUTORIZADO', 'La clave no tiene acceso a este servicio.');
  if (autorizacion.tipo === 'publica') {
    if (!origen || !autorizacion.origenPermitido) return error(403, 'ORIGEN_NO_AUTORIZADO', 'El origen no está autorizado para esta clave.');
    c.header('Access-Control-Allow-Origin', origen);
    c.header('Access-Control-Expose-Headers', CABECERAS_EXPUESTAS);
    c.header('Vary', 'Origin');
  }

  // 4. Parámetros: desconocidos o repetidos → 400; valores no admitidos → 422.
  if (new Set(pares.map(([nombre]) => nombre)).size !== pares.length) {
    return error(400, 'PARAMETRO_NO_VALIDO', 'Hay parámetros repetidos.');
  }
  // Solo los filtros habilitados en la ficha (más los comunes que admita el contrato).
  const habilitados = new Set<string>([...(recurso && servicio ? (servicio.filtros ?? []) : ficha.filtros), ...parametrosComunes]);
  const deshabilitado = pares.find(([nombre]) => !habilitados.has(nombre));
  if (deshabilitado) return error(400, 'PARAMETRO_NO_VALIDO', `Parámetro no válido o no admitido: ${deshabilitado[0]}.`);
  const analizada = servicio.esquemaConsulta.safeParse(Object.fromEntries(pares));
  if (!analizada.success) {
    const problema = analizada.error.issues[0];
    const campo = problema?.code === 'unrecognized_keys' ? problema.keys.join(', ') : problema?.path.join('.');
    return error(400, 'PARAMETRO_NO_VALIDO', `Parámetro no válido o no admitido${campo ? `: ${campo}` : ''}.`);
  }
  const consulta = analizada.data;
  const invalida = servicio.validar?.(consulta, ahora);
  if (invalida) return error(invalida.estado, invalida.codigo, invalida.mensaje);

  if (ficha.ciclo !== 'publicado') return error(503, 'SERVICIO_SUSPENDIDO', 'El servicio no está disponible temporalmente.');

  // 5. Reserva atómica de cuota ANTES de leer datos. Si el gobernador falla, no se sirve.
  let reserva: ResultadoReserva;
  try {
    reserva = await deps.gobernador.reservar({
      aplicacionId: autorizacion.aplicacionId,
      unidades: ficha.unidades,
      publica: autorizacion.tipo === 'publica',
      ahoraMs: ahora.getTime(),
      limiteGlobal: deps.limiteGlobalDiario,
      limiteDiario: autorizacion.limites.diario,
      limitePorMinuto: autorizacion.limites.porMinuto,
      limitePublicoDiario: autorizacion.limites.publicoDiario,
    });
  } catch (causa) {
    console.error('Gobernador de cuotas no disponible', { idPeticion: c.var.idPeticion, causa });
    return error(503, 'CONTROL_NO_DISPONIBLE', 'El control de consumo no está disponible.');
  }
  cabecerasCuota(c, reserva);
  if (!reserva.admitida) {
    if (reserva.reintentarEn) c.header('Retry-After', String(reserva.reintentarEn));
    const mensajes = {
      LIMITE_TEMPORAL: 'Demasiadas peticiones por minuto. Inténtalo en unos segundos.',
      CUOTA_AGOTADA: 'Has alcanzado el límite de consumo. Inténtalo más tarde.',
      LIMITE_GLOBAL: 'La plataforma alcanzó su capacidad diaria. Inténtalo más tarde.',
    } as const;
    const codigo = reserva.codigo ?? 'CUOTA_AGOTADA';
    return error(429, codigo, mensajes[codigo]);
  }

  // 6. Datos: instantánea o cálculo local; nunca un proveedor externo.
  const resultado = await servicio.resolver(consulta, deps, slug);
  if (esError(resultado)) return error(resultado.estado, resultado.codigo, resultado.mensaje);

  const metadatos: Metadatos = { servicio: slug, version: '1', ...resultado.metadatos };
  const cuerpo = JSON.stringify({ exito: true, datos: proyectar(resultado.datos, consulta.campos, servicio.camposMinimos), metadatos });
  const etag = await calcularEtag(cuerpo);
  c.header('ETag', etag);
  c.header('Cache-Control', 'private, no-cache');
  // El 304 se evalúa tras autorizar y reservar: consume cuota igual que un 200.
  if (coincideEtag(c.req.header('If-None-Match'), etag)) return c.body(null, 304);
  c.header('Content-Type', 'application/json; charset=utf-8');
  return c.body(cuerpo, 200);
}

rutaDatos.get('/:servicio', (c) => atender(c, c.req.param('servicio')));
rutaDatos.get('/:servicio/:recurso', (c) => atender(c, c.req.param('servicio'), c.req.param('recurso')));
