import { beforeEach, describe, expect, it, vi } from 'vitest';
import { recargarSiHayVersionNueva } from './version-nueva';

const error = new TypeError('Failed to fetch dynamically imported module: https://portal/chunk-VIEJO.js');

describe('recargarSiHayVersionNueva', () => {
  beforeEach(() => sessionStorage.clear());

  it('recarga en la ruta pedida una sola vez por minuto', () => {
    const ir = vi.fn();
    expect(recargarSiHayVersionNueva({ error, url: '/acceso' }, ir, 1000)).toBe(true);
    expect(recargarSiHayVersionNueva({ error, url: '/acceso' }, ir, 2000)).toBe(false);
    expect(ir).toHaveBeenCalledExactlyOnceWith('/acceso');
    expect(recargarSiHayVersionNueva({ error, url: '/acceso' }, ir, 70_000)).toBe(true);
  });

  it('no recarga por otros errores', () => {
    const ir = vi.fn();
    expect(recargarSiHayVersionNueva({ error: new Error('otro'), url: '/' }, ir)).toBe(false);
    expect(ir).not.toHaveBeenCalled();
  });
});
