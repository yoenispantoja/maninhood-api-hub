import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Contador } from './contador';
import { PreferenciaMovimiento } from './movimiento';

describe('contador', () => {
  it('ofrece el valor final a lectores de pantalla y, sin movimiento, también a la vista', async () => {
    TestBed.inject(PreferenciaMovimiento).reducido.set(true);
    const fixture = TestBed.createComponent(Contador);
    fixture.componentRef.setInput('valor', 13);
    await fixture.whenStable();
    const [lector, visible] = (fixture.nativeElement as HTMLElement).querySelectorAll('span');
    expect(lector?.textContent).toBe('13');
    expect(visible?.textContent).toBe('13');
    fixture.componentRef.setInput('valor', 15);
    await fixture.whenStable();
    expect(visible?.textContent).toBe('15');
  });
});
