import { urlApi } from './configuracion.js';

/**
 * Cliente compartido por todos los widgets de la página: deduplica peticiones
 * idénticas en vuelo y guarda en memoria (nunca en almacenamiento persistente)
 * la última respuesta por clave pública + consulta canónica, para revalidar con ETag.
 */

export interface Respuesta {
  datos: Record<string, unknown>[];
  metadatos: {
    fuentes: { nombre: string; enlace: string; atribucion: string }[];
    fechaActualizacion: string;
    fechaCaducidad: string;
    desactualizado: boolean;
    advertencias?: string[];
  };
}

export type Resultado =
  | { tipo: 'ok'; respuesta: Respuesta }
  | { tipo: 'error'; estado: number; codigo: string; reintentarEn?: number };

const enVuelo = new Map<string, Promise<Resultado>>();
const memoria = new Map<string, { etag: string | null; respuesta: Respuesta; obtenidaEn: number }>();
// Una respuesta se reutiliza mientras dure su vigencia (fechaCaducidad), entre 1 y 30 minutos:
// widgets iguales, o el mismo widget al volver a una página, no repiten la petición.
const REUTILIZAR_MIN_MS = 60_000;
const REUTILIZAR_MAX_MS = 30 * 60_000;

function reutilizable(entrada: { respuesta: Respuesta; obtenidaEn: number }): boolean {
  const vigencia = Date.parse(entrada.respuesta.metadatos.fechaCaducidad) - entrada.obtenidaEn;
  const maximo = Math.min(Math.max(Number.isFinite(vigencia) ? vigencia : 0, REUTILIZAR_MIN_MS), REUTILIZAR_MAX_MS);
  return Date.now() - entrada.obtenidaEn < maximo;
}

export function clave(clavePublica: string, ruta: string, filtros: Record<string, string>): string {
  const consulta = new URLSearchParams(Object.entries(filtros).sort(([a], [b]) => a.localeCompare(b))).toString();
  return `${clavePublica}|${ruta}?${consulta}`;
}

export function consultar(clavePublica: string, ruta: string, filtros: Record<string, string>): Promise<Resultado> {
  const id = clave(clavePublica, ruta, filtros);
  const existente = enVuelo.get(id);
  if (existente) return existente;
  const promesa = pedir(id, clavePublica, ruta).finally(() => enVuelo.delete(id));
  enVuelo.set(id, promesa);
  return promesa;
}

async function pedir(id: string, clavePublica: string, ruta: string): Promise<Resultado> {
  const previa = memoria.get(id);
  if (previa && reutilizable(previa)) return { tipo: 'ok', respuesta: previa.respuesta };
  const cabeceras: Record<string, string> = { 'X-API-Key': clavePublica };
  if (previa?.etag) cabeceras['If-None-Match'] = previa.etag;
  let respuesta: Response;
  try {
    respuesta = await fetch(`${urlApi()}${ruta}?${id.split('?')[1] ?? ''}`, { headers: cabeceras, signal: AbortSignal.timeout(10_000) });
  } catch {
    return { tipo: 'error', estado: 0, codigo: 'RED' };
  }
  if (respuesta.status === 304 && previa) {
    previa.obtenidaEn = Date.now();
    return { tipo: 'ok', respuesta: previa.respuesta };
  }
  if (!respuesta.ok) {
    // 401/403: los datos guardados de esa clave dejan de ser mostrables.
    if (respuesta.status === 401 || respuesta.status === 403) memoria.delete(id);
    const cuerpo = (await respuesta.json().catch(() => null)) as { error?: { codigo?: string } } | null;
    const espera = Number(respuesta.headers.get('Retry-After'));
    return {
      tipo: 'error',
      estado: respuesta.status,
      codigo: cuerpo?.error?.codigo ?? 'DESCONOCIDO',
      ...(Number.isFinite(espera) && espera > 0 && { reintentarEn: espera }),
    };
  }
  const cuerpo = (await respuesta.json()) as Respuesta;
  const etag = respuesta.headers.get('ETag');
  memoria.set(id, { etag, respuesta: cuerpo, obtenidaEn: Date.now() });
  return { tipo: 'ok', respuesta: cuerpo };
}

/** Solo para pruebas. */
export function reiniciarCliente(): void {
  enVuelo.clear();
  memoria.clear();
}
