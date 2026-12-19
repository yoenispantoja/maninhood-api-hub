import { servicioDivisas } from './divisas.js';
import { servicioEfemerides } from './efemerides.js';
import { servicioHora } from './hora.js';
import { servicioNoticias } from './noticias.js';
import { servicioTiempo } from './tiempo.js';
import type { DefinicionServicio } from './tipos.js';

/**
 * Implementaciones por contrato. Si un servicio existe, está publicado, qué
 * filtros admite y cuántas unidades cuesta lo decide su ficha en D1.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- cada servicio tiene su propio tipo de consulta */
export const implementaciones: ReadonlyMap<string, DefinicionServicio<any>> = new Map<string, DefinicionServicio<any>>(
  [servicioHora, servicioEfemerides, servicioDivisas, servicioNoticias, servicioTiempo].map((s) => [s.contrato, s]),
);
