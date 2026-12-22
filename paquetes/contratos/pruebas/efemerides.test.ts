import { describe, expect, it } from 'vitest';
import { esquemaConsultaEfemerides, esquemaEfemeride } from '../src/servicios/efemerides.ts';

describe('contrato de efemérides', () => {
  it('admite las cinco listas y rechaza otras', () => {
    for (const tipo of ['destacadas', 'acontecimientos', 'nacimientos', 'fallecimientos', 'cuba']) expect(esquemaConsultaEfemerides.safeParse({ dia: '22', mes: '12', tipo }).success).toBe(true);
    expect(esquemaConsultaEfemerides.safeParse({ dia: '22', mes: '12', tipo: 'holidays' }).success).toBe(false);
  });

  it('cada elemento declara su lista; «detalle» ya no forma parte del contrato', () => {
    const elemento = { anio: 1900, tipo: 'cuba', titulo: 'Sintético', descripcion: 'Hecho sintético.', categoria: 'historia' };
    expect(esquemaEfemeride.parse({ ...elemento, detalle: 'fuera' })).toEqual(elemento);
    expect(esquemaEfemeride.safeParse({ ...elemento, tipo: undefined }).success).toBe(false);
    expect(esquemaConsultaEfemerides.safeParse({ dia: '22', mes: '12', campos: 'detalle' }).success).toBe(false);
  });
});
