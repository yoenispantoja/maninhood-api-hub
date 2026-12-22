import { expect, it } from 'vitest';
import { CIUDADES_TIEMPO } from '../../../aplicaciones/portal/src/app/compartido/ciudades-tiempo.ts';
import { ciudadesTiempo } from '../src/servicios/tiempo.ts';

it('el panel del widget del tiempo ofrece exactamente las ciudades del contrato', () => {
  expect(CIUDADES_TIEMPO).toEqual(ciudadesTiempo.map((c) => [c.id, c.nombre]));
});
