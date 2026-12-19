import { describe, expect, it } from 'vitest';
import type { Operacion } from '../nucleo/contrato';
import { consultaEjemplo, fragmentos } from './ejemplos';

const operacion: Operacion = {
  ruta: '/v1/efemerides',
  slug: 'efemerides',
  operationId: 'obtenerEfemerides',
  summary: 'Efemérides',
  description: '',
  tags: [],
  estado: 'datos-de-prueba',
  responses: {},
  parameters: [
    { name: 'dia', required: true, schema: { example: '22' } },
    { name: 'mes', required: true, schema: { example: '7' } },
    { name: 'categoria', required: false, schema: {} },
  ],
};

describe('ejemplos de código', () => {
  it('construye la consulta con obligatorios y ejemplos', () => {
    expect(consultaEjemplo(operacion)).toBe('dia=22&mes=7');
  });

  it('sin obligatorios usa un solo filtro con ejemplo, nunca todos a la vez', () => {
    const paises: Operacion = {
      ...operacion,
      parameters: [
        { name: 'codigo', required: false, schema: { example: 'CU' } },
        { name: 'continente', required: false, schema: { example: 'SA' } },
        { name: 'cantidad', required: false, schema: { example: '20' } },
      ],
    };
    expect(consultaEjemplo(paises)).toBe('codigo=CU');
  });

  it('nunca incluye claves reales, solo marcadores', () => {
    for (const { codigo } of fragmentos(operacion)) {
      expect(codigo).not.toMatch(/mhhub_(live|pub)_[A-Za-z0-9_-]{8,}/);
    }
  });

  it('el ejemplo de navegador usa clave pública y los de servidor la privada', () => {
    const [curl, navegador, angular] = fragmentos(operacion);
    expect(curl?.titulo).toContain('privada');
    expect(navegador?.codigo).toContain('clavePublica');
    expect(angular?.codigo).toContain('Nunca pongas la clave privada');
  });
});
