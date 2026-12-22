import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Servicios } from './servicios';

describe('catálogo de servicios', () => {
  // Sin API: la página usa el respaldo estático (la carga desde /catalogo se prueba en catalogo.spec.ts).
  beforeEach(() => vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('sin red'))));

  it('filtra por texto y muestra el estado sin depender del color', async () => {
    TestBed.configureTestingModule({ imports: [Servicios], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Servicios);
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;
    expect(html.querySelectorAll('[data-servicio]').length).toBeGreaterThan(3);

    const buscador = html.querySelector<HTMLInputElement>('#buscar');
    if (!buscador) throw new Error('falta el buscador');
    buscador.value = 'divisas';
    buscador.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    const filas = html.querySelectorAll('[data-servicio]');
    expect(filas).toHaveLength(1);
    expect(filas[0]?.textContent).toContain('Disponible');
  });

  it('muestra un estado vacío si nada coincide', async () => {
    TestBed.configureTestingModule({ imports: [Servicios], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Servicios);
    const html = fixture.nativeElement as HTMLElement;
    const buscador = html.querySelector<HTMLInputElement>('#buscar');
    if (!buscador) throw new Error('falta el buscador');
    buscador.value = 'zzz';
    buscador.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(html.textContent).toContain('Ningún servicio coincide');
  });
});
