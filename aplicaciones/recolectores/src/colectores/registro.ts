import { colectorApagones } from './apagones.js';
import { colectorDivisasCuba } from './divisas-cuba.js';
import { colectorEfemerides } from './efemerides.js';
import type { Colector } from './tipos.js';
import { colectorMarcadores } from './marcadores.js';
import { colectorTiempo } from './tiempo.js';

/** Colectores de servicios activos. Añadir uno exige contrato, ficha, fuentes registradas y su prueba. */
export const colectores: readonly Colector[] = [colectorTiempo, colectorEfemerides, colectorDivisasCuba, colectorApagones, colectorMarcadores];
export { colectorMarcadores };

export const colectorDe = (servicio: string): Colector | undefined => colectores.find((c) => c.servicio === servicio);
