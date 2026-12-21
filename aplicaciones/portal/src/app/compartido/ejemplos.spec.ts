import { describe, expect, it } from 'vitest';
import type { Operacion } from '../nucleo/contrato';
import { consultaEjemplo, consultasDeHoy, fragmentos } from './ejemplos';

const operacion: Operacion = {
  ruta: '/v1/efemerides',
  slug: 'efemerides',
  operationId: 'obtenerEfemerides',
  summary: 'Efemérides',
  description: '',
  tags: [],
  estado: 'disponible',
  responses: {},
  parameters: [
    { name: 'dia', required: true, schema: { example: '22' } },
    { name: 'mes', required: true, schema: { example: '7' } },
    { name: 'categoria', required: false, schema: {} },
  ],
};

describe('ejemplos de código', () => {
  it('las efemérides de ejemplo usan el día de hoy, no una fecha fija', () => {
    expect(consultaEjemplo(operacion, new Date(2026, 11, 21))).toBe('dia=21&mes=12&cantidad=5');
  });

  it('un servicio sin consulta propia usa los obligatorios y ejemplos del contrato', () => {
    expect(consultaEjemplo({ ...operacion, slug: 'nuevo' })).toBe('dia=22&mes=7');
  });

  it('cada servicio publicado tiene una consulta que no sugiere fuentes de prueba', () => {
    const consultas = consultasDeHoy();
    expect(Object.keys(consultas)).toEqual(expect.arrayContaining(['hora', 'divisas', 'efemerides', 'noticias', 'tiempo', 'apagones', 'paises', 'ciudades', 'codigos-postales']));
    expect(Object.values(consultas).join('&')).not.toContain('fuente=jit');
    expect(consultas['codigos-postales']).toBe('pais=ES&codigo=28');
    expect(consultas['divisas']).toBe(''); // sin parámetros: todas las tasas del día de todos los mercados
  });

  it('sin obligatorios usa un solo filtro con ejemplo, nunca todos a la vez', () => {
    const paises: Operacion = {
      ...operacion,
      slug: 'otro',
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
