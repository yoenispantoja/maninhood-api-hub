import { servicioApagones } from './apagones.js';
import { servicioCiudades } from './ciudades.js';
import { servicioCodigosPostales } from './codigos-postales.js';
import { servicioBeisbolCubano } from './beisbol-cubano.js';
import { servicioMarcadores } from './marcadores.js';
import { servicioDivisas } from './divisas.js';
import { servicioEfemerides } from './efemerides.js';
import { servicioHora } from './hora.js';
import { servicioHoroscopo } from './horoscopo.js';
import { servicioPaises } from './paises.js';
import { servicioNoticias } from './noticias.js';
import { servicioNoticiasDeportes } from './noticias-deportes.js';
import { servicioTiempo } from './tiempo.js';
import type { DefinicionServicio } from './tipos.js';

/**
 * Implementaciones por contrato. Si un servicio existe, está publicado, qué
 * filtros admite y cuántas unidades cuesta lo decide su ficha en D1.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- cada servicio tiene su propio tipo de consulta */
export const implementaciones: ReadonlyMap<string, DefinicionServicio<any>> = new Map<string, DefinicionServicio<any>>(
  [servicioHora, servicioEfemerides, servicioDivisas, servicioNoticias, servicioNoticiasDeportes, servicioTiempo, servicioPaises, servicioCiudades, servicioCodigosPostales, servicioApagones, servicioMarcadores, servicioBeisbolCubano, servicioHoroscopo].map((s) => [s.contrato, s]),
);
