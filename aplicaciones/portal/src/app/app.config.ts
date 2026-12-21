import { ViewportScroller } from '@angular/common';
import { type ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling, withNavigationErrorHandler } from '@angular/router';
import { routes } from './app.routes';
import { recargarSiHayVersionNueva } from './nucleo/version-nueva';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // La cabecera es fija: los enlaces a una sección (#ancla) dejan sitio para que no tape el título.
    provideAppInitializer(() => inject(ViewportScroller).setOffset([0, 88])),
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'top' }), withNavigationErrorHandler((error) => void recargarSiHayVersionNueva(error))),
  ],
};
