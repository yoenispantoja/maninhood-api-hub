import { InjectionToken } from '@angular/core';
import { ANUNCIOS, ENTORNO } from './configuracion';

/** Huecos publicitarios del portal. Ninguno en los flujos de clave ni en la consola. */
export type HuecoAnuncio = 'inicio-medio' | 'inicio-final' | 'servicios-lista' | 'galeria-filas' | 'docs-lateral' | 'docs-inferior';

export interface ConfiguracionAnuncios {
  anunciosActivos: boolean;
  /** Identificador de editor de la red publicitaria; sin él no hay anuncios. */
  idEditor: string | null;
  /** Identificador de cada bloque de anuncios creado en la red. */
  huecos: Partial<Record<HuecoAnuncio, string>>;
}

export interface AjustesAnuncios extends ConfiguracionAnuncios {
  /** Dibuja un contorno de posición mientras no hay anuncios: solo en desarrollo. */
  marcadorVisible: boolean;
}

export const AJUSTES_ANUNCIOS = new InjectionToken<AjustesAnuncios>('ajustes-anuncios', {
  providedIn: 'root',
  factory: () => ({ ...ANUNCIOS, marcadorVisible: ENTORNO === 'local' }),
});

export type EstadoHueco = 'activo' | 'marcador' | 'oculto';

export function estadoHueco(a: AjustesAnuncios): EstadoHueco {
  if (a.anunciosActivos && a.idEditor) return 'activo';
  return a.marcadorVisible ? 'marcador' : 'oculto';
}
