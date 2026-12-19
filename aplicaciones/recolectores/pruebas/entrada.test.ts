import { describe, expect, it } from 'vitest';
import * as entrada from '../src/index.js';

describe('módulo principal del Worker', () => {
  it('solo exporta el manejador por defecto: workerd trata cada export como entrypoint y rechaza constantes', () => {
    expect(Object.keys(entrada)).toEqual(['default']);
  });
});
