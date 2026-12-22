import { inject } from '@angular/core';
import { Router, type Routes } from '@angular/router';

// Todas las áreas se cargan bajo demanda: el inicio no paga el peso de docs o consola.
export const routes: Routes = [
  { path: '', title: 'ManinHood API Hub', loadComponent: () => import('./areas/inicio').then((m) => m.Inicio) },
  { path: 'servicios', title: 'Servicios · ManinHood API Hub', loadComponent: () => import('./areas/servicios').then((m) => m.Servicios) },
  { path: 'documentacion', title: 'Documentación · ManinHood API Hub', loadComponent: () => import('./areas/documentacion/indice').then((m) => m.IndiceDocumentacion) },
  { path: 'documentacion/referencia', title: 'Referencia OpenAPI · ManinHood API Hub', loadComponent: () => import('./areas/documentacion/referencia').then((m) => m.Referencia) },
  { path: 'documentacion/:servicio', title: 'Servicio · ManinHood API Hub', loadComponent: () => import('./areas/documentacion/servicio').then((m) => m.DocumentacionServicio) },
  // El antiguo configurador vive en el panel de la galería: sus enlaces siguen funcionando.
  { path: 'widgets/configurador/:servicio', redirectTo: ({ params }) => inject(Router).createUrlTree(['/widgets'], { queryParams: { widget: params['servicio'] } }) },
  { path: 'widgets/configurador', redirectTo: 'widgets' },
  { path: 'widgets', title: 'Widgets · ManinHood API Hub', loadComponent: () => import('./areas/widgets').then((m) => m.Widgets) },
  { path: 'consola', title: 'Consola · ManinHood API Hub', loadComponent: () => import('./areas/consola').then((m) => m.Consola) },
  { path: 'estado', title: 'Estado · ManinHood API Hub', loadComponent: () => import('./areas/estado').then((m) => m.Estado) },
  { path: 'acceso', title: 'Acceso · ManinHood API Hub', loadComponent: () => import('./areas/acceso').then((m) => m.Acceso) },
  { path: 'mi-cuenta', title: 'Mi cuenta · ManinHood API Hub', loadComponent: () => import('./areas/acceso').then((m) => m.AreaProtegida), data: { area: 'cuenta' } },
  { path: 'administracion', title: 'Administración · ManinHood API Hub', loadComponent: () => import('./areas/acceso').then((m) => m.AreaProtegida), data: { area: 'administracion' } },
  // Panel del motor: fuera del menú público y con noindex (lo fija el propio componente).
  { path: 'admin', title: 'Administración del motor · ManinHood API Hub', loadComponent: () => import('./areas/admin/admin').then((m) => m.Admin) },
  { path: 'fuentes', title: 'Fuentes de datos · ManinHood API Hub', loadComponent: () => import('./areas/fuentes').then((m) => m.Fuentes) },
  { path: 'cambios', title: 'Cambios · ManinHood API Hub', loadComponent: () => import('./areas/legal').then((m) => m.Cambios) },
  { path: 'terminos', title: 'Términos · ManinHood API Hub', loadComponent: () => import('./areas/legal').then((m) => m.Terminos) },
  { path: 'privacidad', title: 'Privacidad · ManinHood API Hub', loadComponent: () => import('./areas/legal').then((m) => m.Privacidad) },
  { path: '**', title: 'No encontrada · ManinHood API Hub', loadComponent: () => import('./areas/legal').then((m) => m.NoEncontrada) },
];
