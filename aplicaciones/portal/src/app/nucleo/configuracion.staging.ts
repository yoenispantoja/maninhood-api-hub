import type { ConfiguracionAnuncios } from './anuncios';

/**
 * Sustituye a `configuracion.ts` en el build de staging (fileReplacements de
 * angular.json). Solo contiene datos públicos: el portal es estático.
 */
export const URL_API = 'https://maninhood-api-hub-api-staging.maninhood-api.workers.dev';
export const ENTORNO: 'local' | 'staging' | 'produccion' = 'staging';
/**
 * Clave pública del portal en staging: pública por diseño, revocable y restringida al
 * origen de staging (staging.maninhood-api-hub.pages.dev). Nunca se pone aquí una clave privada.
 */
export const CLAVE_PUBLICA_PORTAL: string | null = 'mhhub_pub_ELYjl_d4iAp2WlsxVlY95YMrDqA-LtFl';
export const ARCHIVO_CLAVE_LOCAL: string | null = null;
export const AYUDA_LOCAL: { semilla: string; api: string } | null = null;
/** Publicidad (ver documentacion/guias/anuncios.md): apagada hasta tener editor y consentimiento. */
export const ANUNCIOS: ConfiguracionAnuncios = {
  anunciosActivos: false,
  idEditor: null,
  huecos: {},
};
