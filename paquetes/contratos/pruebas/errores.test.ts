import { describe, expect, it } from 'vitest';
import { esquemaRespuestaError } from '../src/index.js';

describe('esquemaRespuestaError', () => {
  it('acepta el sobre de error documentado en 04-CONTRATO-REST', () => {
    const ejemplo = {
      exito: false,
      error: { codigo: 'CUOTA_AGOTADA', mensaje: 'Has alcanzado el límite de consumo.' },
      metadatos: { servicio: 'noticias', version: '1', idPeticion: 'ejemplo' },
    };
    expect(esquemaRespuestaError.safeParse(ejemplo).success).toBe(true);
  });

  it('rechaza códigos que no forman parte del contrato', () => {
    const inventado = {
      exito: false,
      error: { codigo: 'OTRO', mensaje: 'x' },
      metadatos: { version: '1', idPeticion: 'x' },
    };
    expect(esquemaRespuestaError.safeParse(inventado).success).toBe(false);
  });
});
