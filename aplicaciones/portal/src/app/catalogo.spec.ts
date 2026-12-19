import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServicioCatalogo, catalogo } from './catalogo';

const esperarMicrotareas = () => new Promise((r) => setTimeout(r));

describe('catálogo desde las fichas del motor', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sustituye el respaldo por lo que publica GET /catalogo', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      new Response(JSON.stringify({ exito: true, datos: [{ id: 'noticias', contrato: 'noticias', nombre: 'Noticias', dominio: 'Actualidad', descripcion: 'Titulares.', filtros: [], widget: false, estado: 'datos-de-prueba' }] })),
    );
    vi.stubGlobal('fetch', fetch);
    const servicio = TestBed.inject(ServicioCatalogo);
    expect(servicio.entradas()).toBe(catalogo);
    servicio.cargar();
    servicio.cargar(); // una sola petición
    await esperarMicrotareas();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls[0]?.[0])).toMatch(/\/catalogo$/);
    expect(servicio.origen()).toBe('api');
    expect(servicio.entradas()).toEqual([{ slug: 'noticias', nombre: 'Noticias', categoria: 'Actualidad', descripcion: 'Titulares.', estado: 'datos-de-prueba', widget: false }]);
  });

  it('si la API no responde se queda el respaldo estático', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('sin red')));
    const servicio = TestBed.inject(ServicioCatalogo);
    servicio.cargar();
    await esperarMicrotareas();
    expect(servicio.origen()).toBe('respaldo');
    expect(servicio.entradas()).toBe(catalogo);
  });
});
