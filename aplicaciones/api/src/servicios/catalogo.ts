import { servicioDivisas } from './divisas.js';
import { servicioEfemerides } from './efemerides.js';
import { servicioHora } from './hora.js';
import type { DefinicionServicio } from './tipos.js';

/** Servicios implementados en código. Su estado operativo (activo/suspendido) vive en D1. */
/* eslint-disable @typescript-eslint/no-explicit-any -- cada servicio tiene su propio tipo de consulta */
export const catalogo: ReadonlyMap<string, DefinicionServicio<any>> = new Map<string, DefinicionServicio<any>>([
  [servicioHora.slug, servicioHora],
  [servicioEfemerides.slug, servicioEfemerides],
  [servicioDivisas.slug, servicioDivisas],
]);
