import type { TipoClave } from './seguridad/claves.js';

/**
 * Interfaces de infraestructura (02-ARQUITECTURA). La lógica de rutas solo
 * conoce estas interfaces; las implementaciones de Cloudflare viven aparte y
 * las pruebas pueden sustituirlas (p. ej. para simular D1 caído).
 */

export interface Autorizacion {
  claveId: string;
  aplicacionId: string;
  tipo: TipoClave;
  claveActiva: boolean;
  expiraEn: string | null;
  aplicacionActiva: boolean;
  servicioPermitido: boolean;
  origenPermitido: boolean;
  estadoServicio: 'activo' | 'suspendido' | 'pendiente' | null;
  limites: { diario: number; porMinuto: number; publicoDiario: number };
}

export interface RegistroCredenciales {
  /** Consulta fresca a la fuente primaria; nunca a una caché eventual. */
  autorizar(hash: string, servicio: string, origen: string | null): Promise<Autorizacion | null>;
  /** Para preflight CORS: ¿alguna clave activa admite este origen? */
  origenRegistrado(origen: string): Promise<boolean>;
}

export interface SolicitudReserva {
  aplicacionId: string;
  unidades: number;
  publica: boolean;
  ahoraMs: number;
  limiteGlobal: number;
  limiteDiario: number;
  limitePorMinuto: number;
  limitePublicoDiario: number;
}

export interface ResultadoReserva {
  admitida: boolean;
  codigo?: 'LIMITE_TEMPORAL' | 'CUOTA_AGOTADA' | 'LIMITE_GLOBAL';
  limite: number;
  restante: number;
  /** Segundos Unix del próximo reinicio diario (medianoche UTC). */
  reinicio: number;
  /** Segundos hasta poder reintentar cuando se deniega. */
  reintentarEn?: number;
}

export interface GobernadorCuotas {
  reservar(solicitud: SolicitudReserva): Promise<ResultadoReserva>;
}

export interface RepositorioInstantaneas {
  /** Lee una instantánea JSON privada; null si no existe. */
  leer(clave: string): Promise<unknown>;
}

export interface Reloj {
  ahora(): Date;
}

export interface Dependencias {
  registro: RegistroCredenciales;
  gobernador: GobernadorCuotas;
  instantaneas: RepositorioInstantaneas;
  reloj: Reloj;
  secretoClaves: string | undefined;
  limiteGlobalDiario: number;
}
