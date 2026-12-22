import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Carrusel } from './carrusel';
import { PreferenciaMovimiento } from './movimiento';

@Component({
  imports: [Carrusel],
  template: `<mh-carrusel etiqueta="Prueba" [elementos]="elementos" [intervalo]="1000"><ng-template let-d>{{ d.titulo }}</ng-template></mh-carrusel>`,
})
class Anfitrion {
  readonly elementos = [{ id: 'a', titulo: 'Uno' }, { id: 'b', titulo: 'Dos' }, { id: 'c', titulo: 'Tres' }];
}

async function montar() {
  const fixture = TestBed.createComponent(Anfitrion);
  await fixture.whenStable();
  const html = fixture.nativeElement as HTMLElement;
  const actual = () => html.querySelector('[aria-roledescription="diapositiva"]:not([inert])')?.textContent?.trim();
  const pulsar = async (accion: string) => {
    html.querySelector<HTMLButtonElement>(`[data-accion="${accion}"]`)?.click();
    await fixture.whenStable();
  };
  return { fixture, html, actual, pulsar };
}

describe('carrusel', () => {
  afterEach(() => vi.useRealTimers());

  it('avanza y retrocede con los botones y las flechas, dando la vuelta', async () => {
    const { fixture, html, actual, pulsar } = await montar();
    expect(actual()).toBe('Uno');
    await pulsar('anterior');
    expect(actual()).toBe('Tres');
    await pulsar('siguiente');
    expect(actual()).toBe('Uno');
    html.querySelector('section')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await fixture.whenStable();
    expect(actual()).toBe('Dos');
  });

  it('avanza solo hasta que se pausa, y entonces anuncia los cambios', async () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(Anfitrion);
    await vi.advanceTimersByTimeAsync(1100);
    const html = fixture.nativeElement as HTMLElement;
    const pista = html.querySelector('[aria-live]');
    const actual = () => html.querySelector('[aria-roledescription="diapositiva"]:not([inert])')?.textContent?.trim();
    expect(actual()).toBe('Dos');
    expect(pista?.getAttribute('aria-live')).toBe('off');
    html.querySelector<HTMLButtonElement>('[data-accion="pausa"]')?.click();
    await vi.advanceTimersByTimeAsync(5000);
    expect(actual()).toBe('Dos');
    expect(pista?.getAttribute('aria-live')).toBe('polite');
  });

  it('con movimiento reducido no avanza solo ni ofrece pausa', async () => {
    TestBed.inject(PreferenciaMovimiento).reducido.set(true);
    const { html } = await montar();
    expect(html.querySelector('[data-accion="pausa"]')).toBeNull();
    expect(html.querySelector('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
  });
});
