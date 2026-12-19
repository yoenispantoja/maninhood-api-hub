import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Admin } from './admin';
import { ClienteAdmin } from './cliente-admin';

const respuesta = (datos: unknown, estado = 200) =>
  new Response(JSON.stringify(estado < 400 ? { exito: true, datos } : { exito: false, error: { codigo: 'TOKEN_NO_VALIDO', mensaje: 'Falta el token de administración o no es válido.' } }), { status: estado });

describe('panel de administración', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('sin token pide acceso, marca noindex y no llama a la API', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const fixture = TestBed.createComponent(Admin);
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;
    expect(html.querySelector('#token')).not.toBeNull();
    expect(html.querySelector('[role=tablist]')).toBeNull();
    expect(document.querySelector('meta[name=robots]')?.getAttribute('content')).toBe('noindex, nofollow');
    expect(fetch).not.toHaveBeenCalled();
    fixture.destroy();
    expect(document.querySelector('meta[name=robots]')).toBeNull();
  });

  it('un token rechazado no se guarda; uno válido se guarda solo en sessionStorage', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(respuesta(null, 401)).mockResolvedValue(respuesta({ actor: 'operador-secreto' }));
    vi.stubGlobal('fetch', fetch);
    const cliente = TestBed.inject(ClienteAdmin);
    await expect(cliente.entrar('x'.repeat(64))).rejects.toThrow('no es válido');
    expect(sessionStorage.getItem('mh-admin-token')).toBeNull();
    await cliente.entrar('y'.repeat(64));
    expect(sessionStorage.getItem('mh-admin-token')).toBe('y'.repeat(64));
    expect(localStorage.getItem('mh-admin-token')).toBeNull();
    const [url, init] = fetch.mock.calls[1] ?? [];
    expect(String(url)).toMatch(/\/admin\/v1\/sesion$/);
    expect(new Headers(init?.headers).get('Authorization')).toBe(`Bearer ${'y'.repeat(64)}`);
    cliente.salir();
    expect(sessionStorage.getItem('mh-admin-token')).toBeNull();
  });

  it('con sesión muestra las pestañas, carga las fichas y navega con el teclado', async () => {
    sessionStorage.setItem('mh-admin-token', 'z'.repeat(64));
    const ficha = {
      id: 'hora', nombre: 'Hora mundial', dominio: 'Utilidades', descripcion: 'Hora actual.', contrato: 'hora', filtros: ['zonas'], origen: 'calculo',
      fuente: { nombre: 'IANA', licencia: 'Dominio público', urlTerminos: null, atribucion: '', estado: 'aprobado', notas: '' },
      frescura: { actualizacionMinutos: null, vigenciaHoras: 1, antiguedadMaximaHoras: 1 }, ciclo: 'publicado', visibilidad: 'visible', widget: true,
      datosDePrueba: false, unidades: 1, actualizadoEn: '2026-12-18T00:00:00.000Z', contratoRegistrado: true, filtrosDisponibles: ['zonas'], transiciones: ['pausado'],
    };
    vi.stubGlobal('fetch', vi.fn<typeof globalThis.fetch>().mockImplementation(async (url) => respuesta(String(url).endsWith('/fuentes') ? [] : [ficha])));
    const fixture = TestBed.createComponent(Admin);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;
    const botones = () => [...html.querySelectorAll<HTMLButtonElement>('[role=tab]')];
    expect(botones().map((p) => p.textContent?.trim())).toEqual(['Noticias', 'Servicios']);
    expect(botones()[0]?.getAttribute('aria-selected')).toBe('true');
    html.querySelector('[role=tablist]')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
    expect(botones()[1]?.getAttribute('aria-selected')).toBe('true');
    expect(html.textContent).toContain('Hora mundial');
    expect(html.textContent).toContain('Publicado');
    // Las reglas, las ediciones y el registro viven tras «Opciones avanzadas».
    [...html.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes('Opciones avanzadas'))?.click();
    await fixture.whenStable();
    expect(botones().map((p) => p.textContent?.trim())).toEqual(['Noticias', 'Servicios', 'Reglas', 'Edición', 'Registro']);
    fixture.destroy();
  });
});
