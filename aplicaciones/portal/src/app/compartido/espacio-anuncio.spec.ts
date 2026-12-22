import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AJUSTES_ANUNCIOS, type AjustesAnuncios } from '../nucleo/anuncios';
import { ANUNCIOS } from '../nucleo/configuracion';
import { ANUNCIOS as ANUNCIOS_STAGING } from '../nucleo/configuracion.staging';
import { EspacioAnuncio } from './espacio-anuncio';

async function montar(ajustes: Partial<AjustesAnuncios>) {
  TestBed.configureTestingModule({ providers: [{ provide: AJUSTES_ANUNCIOS, useValue: { anunciosActivos: false, idEditor: null, huecos: {}, marcadorVisible: false, ...ajustes } }] });
  const fixture = TestBed.createComponent(EspacioAnuncio);
  fixture.componentRef.setInput('hueco', 'inicio-medio');
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe('hueco publicitario', () => {
  it('viene apagado en todos los entornos', () => {
    for (const a of [ANUNCIOS, ANUNCIOS_STAGING]) expect(a).toEqual({ anunciosActivos: false, idEditor: null, huecos: {} });
  });

  it('apagado y publicado no ocupa nada', async () => {
    const html = await montar({});
    expect(html.hasAttribute('hidden')).toBe(true);
    expect(html.textContent?.trim()).toBe('');
  });

  it('en desarrollo dibuja su contorno', async () => {
    expect((await montar({ marcadorVisible: true })).textContent).toContain('Espacio publicitario');
  });

  it('solo se activa con editor, se etiqueta y no carga scripts', async () => {
    const sinEditor = await montar({ anunciosActivos: true });
    expect(sinEditor.hasAttribute('hidden')).toBe(true);
    TestBed.resetTestingModule();
    const html = await montar({ anunciosActivos: true, idEditor: 'editor-prueba', huecos: { 'inicio-medio': '123' } });
    expect(html.textContent).toContain('Publicidad');
    expect(html.querySelector('[data-hueco="123"]')).not.toBeNull();
    expect(html.querySelector('script')).toBeNull();
  });
});
