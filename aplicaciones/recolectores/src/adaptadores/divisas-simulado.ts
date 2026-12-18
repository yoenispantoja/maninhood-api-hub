import { z } from 'zod';
import { monedasInternacionales } from '@maninhood/contratos';
import fixture from '../../../../pruebas/fixtures/divisas/fixture-internacional.json';
import type { AdaptadorProveedor } from '../tipos.js';

/**
 * Adaptador SIMULADO de divisas: imita la forma de una respuesta de tipos de
 * referencia (base EUR) con tasas sintéticas del fixture. No hace peticiones.
 * El adaptador real (candidato: tipos de referencia del BCE) se añadirá cuando
 * Yoenis apruebe la fuente; ver especificaciones/fuentes/divisas.md.
 */
const esquemaOrigen = z.object({
  base: z.literal('EUR'),
  date: z.iso.date(),
  rates: z.record(z.string(), z.number().positive()),
});

export interface PublicacionDivisas {
  fecha: string;
  tasasEur: Record<string, number>;
}

export const adaptadorDivisasSimulado: AdaptadorProveedor<PublicacionDivisas> = {
  identificador: 'divisas-simulado',
  async obtener() {
    const { tasasEur, fecha } = fixture.datos;
    const { EUR: _eur, ...rates } = tasasEur;
    return { base: 'EUR', date: fecha, rates };
  },
  normalizar(origen) {
    const { date, rates } = esquemaOrigen.parse(origen);
    const admitidas = new Set<string>(monedasInternacionales);
    // Se descartan monedas desconocidas en vez de confiar en el proveedor.
    const tasasEur = Object.fromEntries(Object.entries(rates).filter(([moneda]) => admitidas.has(moneda)));
    return { fecha: date, tasasEur: { ...tasasEur, EUR: 1 } };
  },
};
