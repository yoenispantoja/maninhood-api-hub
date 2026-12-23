import type { ConfiguracionAnuncios } from './anuncios';

/**
 * Sustituye a `configuracion.ts` en el build de producción (hub.manin-hood.com) (fileReplacements de
 * angular.json). Solo contiene datos públicos: el portal es estático.
 */
export const URL_API = 'https://maninhood-api-hub-api-produccion.maninhood-api.workers.dev';
export const ENTORNO: 'local' | 'staging' | 'produccion' = 'produccion';
/**
 * Clave pública del portal en producción: pública por diseño, revocable y restringida al
 * origen del portal (https://hub.manin-hood.com). Nunca se pone aquí una clave privada.
 */
export const CLAVE_PUBLICA_PORTAL: string | null = 'mhhub_pub_m1fA8IiEifK4Wl-LgT2qJyzjZ9S4vTRA';
export const ARCHIVO_CLAVE_LOCAL: string | null = null;
export const AYUDA_LOCAL: { semilla: string; api: string } | null = null;
/** Publicidad (ver documentacion/guias/anuncios.md): apagada hasta tener editor y consentimiento. */
export const ANUNCIOS: ConfiguracionAnuncios = {
  anunciosActivos: false,
  idEditor: null,
  huecos: {},
};
