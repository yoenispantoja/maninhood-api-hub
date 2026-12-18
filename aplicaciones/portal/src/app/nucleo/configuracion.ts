/**
 * URL de la API. En local apunta a `wrangler dev`. Staging se compila con
 * `ng build -c staging` (sustitución de archivo), nunca con claves aquí:
 * el portal es estático y público, así que no contiene secretos.
 */
export const URL_API = 'http://127.0.0.1:8787';
/** Entorno del build; `configuracion.staging.ts` lo sustituye por 'staging'. */
export const ENTORNO: 'local' | 'staging' = 'local';
