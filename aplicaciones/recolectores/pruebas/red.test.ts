import { describe, expect, it } from 'vitest';
import { ErrorRed, obtenerJsonSeguro, obtenerTextoSeguro } from '../src/red.js';

const base = { hostsPermitidos: ['proveedor.example'], timeoutMs: 1000, maximoBytes: 100, tiposContenido: ['application/json'] };
const json = (cuerpo: string, init: ResponseInit = {}) =>
  new Response(cuerpo, { ...init, headers: { 'Content-Type': 'application/json', ...init.headers } });
const con = (respuesta: () => Response | Promise<Response>) => ({ ...base, fetch: (async () => respuesta()) as typeof fetch });

// T17: el recolector solo lee de hosts aprobados y nunca sigue al atacante.
describe('lectura segura de proveedores (SSRF)', () => {
  it.each([
    'http://proveedor.example/datos',
    'https://otro.example/datos',
    'https://usuario:clave@proveedor.example/datos',
    'https://169.254.169.254/latest',
  ])('rechaza %s sin conectar', async (url) => {
    let llamado = false;
    const opciones = { ...base, fetch: (async () => ((llamado = true), json('{}'))) as typeof fetch };
    await expect(obtenerJsonSeguro(url, opciones)).rejects.toThrow(ErrorRed);
    expect(llamado).toBe(false);
  });

  it('no sigue redirecciones', async () => {
    const r = con(() => new Response(null, { status: 302, headers: { Location: 'https://interno.example' } }));
    await expect(obtenerJsonSeguro('https://proveedor.example/x', r)).rejects.toThrow('Redirección no permitida');
  });

  it('robots.txt redirigido cuenta como ausente (sin seguir la redirección); un feed redirigido sigue rechazado', async () => {
    let destinos = 0;
    const redirige = { ...base, tiposContenido: ['text/plain'], fetch: (async () => (destinos++, new Response(null, { status: 301, headers: { Location: 'https://otra.example/doc' } }))) as typeof fetch };
    await expect(obtenerTextoSeguro('https://proveedor.example/robots.txt', { ...redirige, admitir404: true })).resolves.toMatchObject({ estado: 404, texto: '' });
    await expect(obtenerTextoSeguro('https://proveedor.example/feed', redirige)).rejects.toThrow('Redirección no permitida');
    expect(destinos).toBe(2);
  });

  it('corta respuestas demasiado grandes aunque no declaren tamaño', async () => {
    await expect(obtenerJsonSeguro('https://proveedor.example/x', con(() => json(`"${'a'.repeat(500)}"`)))).rejects.toThrow('demasiado grande');
  });

  it('rechaza tipos de contenido no esperados', async () => {
    const html = con(() => new Response('<script>alert(1)</script>', { headers: { 'Content-Type': 'text/html' } }));
    await expect(obtenerJsonSeguro('https://proveedor.example/x', html)).rejects.toThrow('Tipo de contenido');
  });

  it('429 es reintentable y respeta Retry-After', async () => {
    const error = await obtenerJsonSeguro('https://proveedor.example/x', con(() => json('{}', { status: 429, headers: { 'Retry-After': '7' } }))).catch((e: unknown) => e);
    expect(error).toMatchObject({ reintentable: true, reintentarEnSegundos: 7 });
  });

  it('devuelve el JSON válido', async () => {
    expect(await obtenerJsonSeguro('https://proveedor.example/x', con(() => json('{"ok":true}')))).toEqual({ ok: true });
  });
});
