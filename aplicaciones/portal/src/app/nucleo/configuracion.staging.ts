/**
 * Sustituye a `configuracion.ts` en el build de staging (fileReplacements de
 * angular.json). Solo contiene datos públicos: el portal es estático.
 */
export const URL_API = 'https://maninhood-api-hub-api-staging.maninhood-api.workers.dev';
export const ENTORNO: 'local' | 'staging' = 'staging';
