import type { CicloServicio } from '@maninhood/contratos';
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
  /** Ficha del servicio (fuente primaria, D1): null si no existe. */
  ficha: { ciclo: CicloServicio; contrato: string; filtros: string[]; unidades: number } | null;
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
  /** Límite ligero de /admin/v1: ventana por minuto separada de las cuotas públicas. */
  admitirAdmin(ahoraMs: number, limitePorMinuto: number): Promise<boolean>;
}

export interface RepositorioInstantaneas {
  /** Lee una instantánea JSON privada; null si no existe. */
  leer(clave: string): Promise<unknown>;
}

/**
 * Puente al Worker de recolectores (service binding). La API nunca importa
 * adaptadores de proveedores: solo pide al recolector que ejecute o pruebe.
 */
export interface ClienteRecolector {
  ejecutar(accion: 'probar-fuente' | 'ejecutar' | 'vista-previa' | 'publicar-edicion', cuerpo: Record<string, unknown>): Promise<{ estado: number; cuerpo: unknown }>;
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
  recolector: ClienteRecolector;
  /** Secreto del operador para /admin/v1 (provisional hasta el login con rol). */
  secretoAdmin: string | undefined;
  /** Orígenes exactos del portal que pueden llamar a /admin/v1. */
  origenesAdmin: readonly string[];
}
