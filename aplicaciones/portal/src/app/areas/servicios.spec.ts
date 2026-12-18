import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { Servicios } from './servicios';

describe('catálogo de servicios', () => {
  it('filtra por texto y muestra el estado sin depender del color', async () => {
    TestBed.configureTestingModule({ imports: [Servicios], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Servicios);
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;
    expect(html.querySelectorAll('tbody tr').length).toBeGreaterThan(3);

    const buscador = html.querySelector<HTMLInputElement>('#buscar');
    if (!buscador) throw new Error('falta el buscador');
    buscador.value = 'divisas';
    buscador.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    const filas = html.querySelectorAll('tbody tr');
    expect(filas).toHaveLength(1);
    expect(filas[0]?.textContent).toContain('Solo datos de prueba');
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
