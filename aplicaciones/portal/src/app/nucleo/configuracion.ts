import type { ConfiguracionAnuncios } from './anuncios';

/**
 * Configuración del build LOCAL. Staging la sustituye por `configuracion.staging.ts`
 * (fileReplacements de angular.json): todo lo que solo tiene sentido en una máquina de
 * desarrollo vive aquí y no debe copiarse al otro archivo, para que no se compile en
 * el portal publicado. El portal es estático y público: nada de esto es secreto.
 */
export const URL_API = 'http://127.0.0.1:8787';
/** Entorno del build; `configuracion.staging.ts` lo sustituye por 'staging'. */
export const ENTORNO: 'local' | 'staging' | 'produccion' = 'local';
/** Clave pública del portal. En local la escribe la semilla en `public/clave-publica.json` (ignorado por Git). */
export const CLAVE_PUBLICA_PORTAL: string | null = null;
export const ARCHIVO_CLAVE_LOCAL: string | null = '/clave-publica.json';
/** Pistas para quien desarrolla el portal; en staging son `null` y no se compilan. */
export const AYUDA_LOCAL: { semilla: string; api: string } | null = {
  semilla: 'En local, ejecuta npm run semilla: crea y guarda la clave pública del portal de desarrollo.',
  api: 'En local, ejecuta npm run dev.',
};
/** Publicidad (ver documentacion/guias/anuncios.md): apagada hasta tener editor y consentimiento. */
export const ANUNCIOS: ConfiguracionAnuncios = {
  anunciosActivos: false,
  idEditor: null,
  huecos: {},
};
