import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

// Verifica que los bindings emulados de Fase 0 existen y responden en local.
describe('entorno local emulado', () => {
  it('KV guarda y lee', async () => {
    await env.DATOS_KV.put('prueba:fase0', 'ok');
    expect(await env.DATOS_KV.get('prueba:fase0')).toBe('ok');
  });

  it('D1 ejecuta consultas', async () => {
    const fila = await env.REGISTRO_D1.prepare('SELECT 1 AS uno').first<{ uno: number }>();
    expect(fila?.uno).toBe(1);
  });

  it('el Durable Object de cuotas usa SQLite', async () => {
    const gobernador = env.CUOTAS_DO.getByName('central');
    expect(await gobernador.diagnostico()).toBe(true);
  });
});
